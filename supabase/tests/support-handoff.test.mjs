import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";

const [owner, member, teammate, viewer, outsider] = Array.from({ length: 5 }, randomUUID);
const migrations = new URL("../migrations/", import.meta.url);

async function setup(t) {
  const db = new PGlite({ extensions: { btree_gist } });
  t.after(() => db.close());
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema auth to authenticated;
  `);
  for (const file of (await readdir(migrations)).filter(name => name.endsWith(".sql")).sort()) {
    await db.exec(await readFile(new URL(file, migrations), "utf8"));
  }
  for (const actor of [owner, member, teammate, viewer, outsider]) {
    await db.query("insert into auth.users values ($1)", [actor]);
  }
  await db.query(`
    insert into personal_workspaces (owner_id,name,display_name)
    values ($1,'Oficina A','Adriana'),($2,'Estúdio B','Bruno'),($3,'Negócio C','Cecília')
  `, [owner, outsider, member]);
  const { rows } = await db.query("select id,workspace_owner_id from organizations");
  const org = rows.find(row => row.workspace_owner_id === owner).id;
  const other = rows.find(row => row.workspace_owner_id === outsider).id;
  await db.query("update organizations set segment=null");
  await db.query(`
    insert into organization_members (organization_id,user_id,role)
    values ($1,$2,'member'),($1,$3,'member'),($1,$4,'viewer')
  `, [org, member, teammate, viewer]);

  async function login(actor) {
    await db.exec("reset role");
    if (actor === "service_role" || actor === "anon") {
      await db.exec(actor === "anon" ? "set role anon" : "set role service_role");
    } else {
      await db.exec("set role authenticated");
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [actor]);
    }
  }
  const receive = (inputOrg, thread, event, body, reason = null, hot = false) =>
    rpc("support_receive", [inputOrg, thread, event, body, reason, hot]);
  const claim = (thread, inputOrg = org) => rpc("support_claim_turn", [inputOrg, thread]);
  const finish = (thread, turn, body, reason = null, inputOrg = org) =>
    rpc("support_finish_turn", [inputOrg, thread, turn.message_id, turn.claim_token, turn.revision, body, reason]);
  async function rpc(name, values) {
    const signature = values.map((_, i) => "$" + (i + 1)).join(",");
    const { rows: [{ result }] } = await db.query("select public." + name + "(" + signature + ") as result", values);
    return result;
  }
  return { db, org, other, login, rpc, receive, claim, finish };
}

test("atalhos usam o perfil isolado e contabilizam o primeiro uso por tipo no atendimento assumido", async t => {
  const {db, org, other, login, rpc, receive} = await setup(t);
  const record = (conversation, revision, shortcut, workspace = org) => rpc(
    "record_support_quick_reply", [workspace, conversation, revision, shortcut],
  );
  await login(owner);
  await db.query(`
    insert into organization_business_profiles (organization_id,business_name,services,payment,pix_key,location)
    values ($1,'Oficina Exemplo','Revisão — R$ 200','Cartão','pix@oficina.example','Rua Exemplo, 10')
  `, [org]);
  await login("service_role");
  const {conversation_id:conversation, episode_id:episode} = await receive(org, null, randomUUID(), "Preciso de ajuda humana.", "human_requested");
  await db.exec("reset role");
  await db.query("update organization_members set role='admin' where organization_id=$1 and user_id=$2", [org, teammate]);
  await login(teammate);
  assert.equal((await db.query("update organization_business_profiles set scheduling='https://agenda.example' where organization_id=$1", [org])).affectedRows, 1);

  await login(member);
  const {rows:[profile]} = await db.query("select pix_key, location, scheduling, services, payment from organization_business_profiles where organization_id=$1", [org]);
  assert.deepEqual(profile, {pix_key:"pix@oficina.example", location:"Rua Exemplo, 10", scheduling:"https://agenda.example",
    services:"Revisão — R$ 200", payment:"Cartão"});
  assert.equal((await db.query("update organization_business_profiles set pix_key='mudanca@oficina.example' where organization_id=$1", [org])).affectedRows, 0);
  assert.equal(await record(conversation, 2, "pix"), false);
  assert.equal(await rpc("support_assume", [org, conversation, 2]), true);
  assert.equal(await record(conversation, 2, "pix"), false);
  assert.equal(await record(conversation, 3, "pix"), true);
  assert.equal(await record(conversation, 3, "pix"), true);
  assert.equal(await record(conversation, 3, "scheduling"), true);
  await assert.rejects(db.query("select * from saints_private.support_quick_reply_uses"), {code:"42501"});

  await login(teammate);
  assert.equal(await record(conversation, 3, "pix"), false);
  await login(viewer);
  await assert.rejects(record(conversation, 3, "pix"), {code:"42501"});
  await login(outsider);
  assert.deepEqual((await db.query("select pix_key from organization_business_profiles where organization_id=$1", [org])).rows, []);
  await assert.rejects(record(conversation, 3, "pix"), {code:"42501"});
  assert.equal(await record(conversation, 3, "pix", other), false);
  await login("anon");
  await assert.rejects(record(conversation, 3, "pix"), {code:"42501"});
  await login("service_role");
  await assert.rejects(record(conversation, 3, "pix"), {code:"42501"});

  await db.exec("reset role");
  assert.deepEqual((await db.query(`
    select handoff_id,shortcut from saints_private.support_quick_reply_uses where organization_id=$1 order by shortcut
  `, [org])).rows, [{handoff_id:episode,shortcut:"pix"},{handoff_id:episode,shortcut:"scheduling"}]);
  assert.deepEqual((await db.query("select role from support_messages where organization_id=$1 and conversation_id=$2", [org,conversation])).rows, [{role:"customer"}]);
});

test("support persists failures, deduplicates events, and scopes queue and actions to the organization", async t => {
  const { db, org, other, login, rpc, receive, claim } = await setup(t);
  const event = randomUUID();
  await login("service_role");
  const intake = () => receive(org, null, event, "Qual é a chave Pix para pagar agora?", "purchase_intent", true);
  const [first, duplicate] = await Promise.all([intake(), intake()]);
  const { conversation_id: thread, episode_id: episode } = first;
  assert.ok(thread && episode);
  assert.equal(first.duplicate, false);
  assert.deepEqual(duplicate, { ...first, duplicate: true });
  await assert.rejects(receive(org, randomUUID(), event, "Qual é a chave Pix para pagar agora?"), { code: "22023" });
  await assert.rejects(receive(other, thread, event, "Conversa de outra empresa"), { code: "P0002" });
  assert.equal(await receive(other, null, event, "Identificador igual em outra empresa").then(row => row.duplicate), false);
  assert.equal(await claim(thread), null);
  assert.equal(await rpc("support_claim_alert", [other, episode]), false);
  const claims = await Promise.all([rpc("support_claim_alert", [org, episode]), rpc("support_claim_alert", [org, episode])]);
  assert.deepEqual(claims.sort(), [false, true]);
  assert.equal(await rpc("support_finish_alert", [org, episode, "failed"]), true);
  assert.equal(await rpc("support_claim_alert", [org, episode]), false);
  assert.equal(await rpc("support_finish_alert", [org, episode, "delivered"]), false);
  assert.equal((await receive(org, thread, randomUUID(), "Aguardo uma pessoa", "human_requested")).episode_id, episode);

  await login(viewer);
  const scoped = await db.query("select state,hot_lead from support_threads");
  assert.deepEqual(scoped.rows, [{ state: "waiting_human", hot_lead: true }]);
  const summaries = await rpc("support_latest_handoffs", [org, [thread]]);
  assert.deepEqual(summaries.map(row => [row.id, row.reason, row.alert_status]), [[episode, "purchase_intent", "failed"]]);
  assert.deepEqual(await rpc("support_latest_handoffs", [other, [thread]]), []);
  await assert.rejects(rpc("support_latest_handoffs", [org, Array(27).fill(thread)]), { code: "22023" });
  await assert.rejects(rpc("support_assume", [org, thread, 2]), { code: "42501" });
  await assert.rejects(claim(thread), { code: "42501" });
  await assert.rejects(db.query("select claim_token from support_messages"), { code: "42501" });
  await assert.rejects(db.query("update support_threads set state = 'ai'"), { code: "42501" });

  await login(outsider);
  assert.deepEqual((await db.query("select id from support_threads where organization_id = $1", [org])).rows, []);
  assert.deepEqual((await db.query("select body from support_messages")).rows, [{ body: "Identificador igual em outra empresa" }]);
  assert.deepEqual((await db.query("select id from support_handoffs")).rows, []);
  await assert.rejects(rpc("support_assume", [org, thread, 2]), { code: "42501" });
  await login("anon");
  await assert.rejects(db.query("select id from support_threads"), { code: "42501" });
  await assert.rejects(rpc("support_latest_handoffs", [org, [thread]]), { code: "42501" });

  await login(member);
  const assignments = await Promise.all([rpc("support_assume", [org, thread, 2]), rpc("support_assume", [org, thread, 2])]);
  assert.deepEqual(assignments.sort(), [false, true]);
  assert.deepEqual((await db.query("select state,assignee_id,assignee_label,revision from support_threads")).rows,
    [{ state: "human", assignee_id: member, assignee_label: "Cecília", revision: 3 }]);
  const replyEvent = randomUUID();
  assert.equal(await rpc("support_reply", [org, thread, 3, replyEvent, "Vou acompanhar seu pedido."]), true);
  assert.equal(await rpc("support_reply", [org, thread, 3, replyEvent, "Vou acompanhar seu pedido."]), true);
  await assert.rejects(rpc("support_reply", [org, thread, 3, replyEvent, "Texto diferente."]), { code: "22023" });
  await login(teammate);
  await assert.rejects(rpc("support_reply", [org, thread, 3, randomUUID(), "Sem atribuição."]), { code: "42501" });
  await assert.rejects(rpc("support_release", [org, thread, 3]), { code: "42501" });
  await login(owner);
  assert.equal(await rpc("support_release", [org, thread, 3]), true);
  const [closed] = await rpc("support_latest_handoffs", [org, [thread]]);
  assert.ok(Date.parse(closed.queued_at) <= Date.parse(closed.claimed_at));
  assert.ok(Date.parse(closed.claimed_at) <= Date.parse(closed.closed_at));
  assert.equal(closed.alert_status, "failed");
  assert.equal((await db.query("select count(*)::int as replies from support_messages where role = 'human'")).rows[0].replies, 1);
});

test("support leases are FIFO and a handoff invalidates drafts until a new message after release", async t => {
  const { db, org, login, rpc, receive, claim, finish } = await setup(t);
  await login("service_role");
  const first = await receive(org, null, randomUUID(), "Primeira dúvida");
  const thread = first.conversation_id;
  await receive(org, thread, randomUUID(), "Segunda dúvida");
  const oldTurn = await claim(thread);
  assert.equal(oldTurn.body, "Primeira dúvida");
  assert.equal(await claim(thread), null);

  await db.exec("reset role");
  await db.query("update support_messages set claim_expires_at = now() - interval '1 second' where id = $1", [oldTurn.message_id]);
  await login("service_role");
  const liveTurn = await claim(thread);
  assert.equal(liveTurn.message_id, oldTurn.message_id);
  assert.notEqual(liveTurn.claim_token, oldTurn.claim_token);
  assert.equal((await finish(thread, oldTurn, "Resposta atrasada")).applied, false);
  const outOfScope = await finish(thread, liveTurn, "Rascunho que nunca deve aparecer", "out_of_scope");
  assert.equal(outOfScope.applied, true);
  assert.ok(outOfScope.episode_id);
  assert.equal(await claim(thread), null);

  await login(member);
  assert.equal(await rpc("support_assume", [org, thread, 2]), true);
  await login("service_role");
  await receive(org, thread, randomUUID(), "Mensagem recebida durante controle humano");
  assert.equal(await claim(thread), null);
  await login(member);
  assert.equal(await rpc("support_release", [org, thread, 3]), true);
  await login("service_role");
  assert.equal(await claim(thread), null);
  assert.equal((await finish(thread, liveTurn, "Resposta atrasada após devolução")).applied, false);
  await receive(org, thread, randomUUID(), "Mensagem nova");
  const newTurn = await claim(thread);
  assert.equal(newTurn.body, "Mensagem nova");
  assert.equal((await finish(thread, newTurn, "Resposta válida")).applied, true);
  assert.equal((await finish(thread, newTurn, "Cópia")).applied, false);

  await receive(org, thread, randomUUID(), "Mais uma dúvida");
  const interrupted = await claim(thread);
  const explicit = await receive(org, thread, randomUUID(), "Preciso falar com uma pessoa.", "human_requested");
  assert.notEqual(explicit.episode_id, outOfScope.episode_id);
  assert.equal((await finish(thread, interrupted, "Resposta interrompida")).applied, false);
  await login(member);
  assert.equal(await rpc("support_assume", [org, thread, 5]), true);
  await login(owner);
  assert.equal(await rpc("support_release", [org, thread, 6]), true);
  await login("service_role");
  assert.equal((await finish(thread, interrupted, "Resposta interrompida mesmo após retomada")).applied, false);
  await login(owner);
  assert.deepEqual((await db.query("select body from support_messages where role = 'assistant'")).rows, [{ body: "Resposta válida" }]);
  const [latest] = await rpc("support_latest_handoffs", [org, [thread]]);
  assert.equal(latest.reason, "human_requested");
});
