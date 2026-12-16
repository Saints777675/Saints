import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const owner = "20000000-0000-4000-8000-000000000001";
const other = "20000000-0000-4000-8000-000000000002";
const reader = "20000000-0000-4000-8000-000000000003";
const slug = "p-" + "a".repeat(24);
const migration = id => readFile(new URL("../migrations/" + id + ".sql", import.meta.url), "utf8");

test("Página Expressa isola organizações, aprova versões e serve somente publicações", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role authenticated; create role anon; create role service_role; create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to authenticated;`);
    for (const id of [
      "20261128015738_personal_workspaces", "20261128144510_organization_core", "20261128144512_organization_crm",
      "20261128150000_crm_opportunities", "20261128153000_crm_pilot_workflow", "20261204121808_workspace_experience",
      "20261212161853_organization_essential_plan",
    ]) await db.exec(await migration(id));
    await db.query("insert into auth.users values ($1),($2),($3)", [owner, other, reader]);
    await db.query("insert into personal_workspaces(owner_id,name,display_name) values($1,'Empresa A','Teste A'),($2,'Empresa B','Teste B')", [owner, other]);
    const { rows } = await db.query("select id,workspace_owner_id from organizations");
    const a = rows.find(item => item.workspace_owner_id === owner).id;
    const b = rows.find(item => item.workspace_owner_id === other).id;
    await db.query("insert into organization_members (organization_id,user_id,role) values ($1,$2,'viewer')", [a, reader]);
    await db.exec("alter table organization_business_profiles add column location text not null default '' check(char_length(location)<=300)");
    await db.query("insert into organization_business_profiles(organization_id,business_name,services,payment,location) values($1,'Oficina fictícia','Manutenção','Pagamento privado','Endereço existente')", [a]);
    await db.exec(await migration("20261216150000_capture_pages"));

    async function identity(role, user = "") {
      await db.exec("reset role");
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
      await db.exec("set role " + role);
    }
    const change = (org, action, revision, profile, path=null) =>
      db.query("select status,slug,revision from change_capture_page($1,$2,$3,$4,$5)", [org, action, revision, profile, path]);
    const read = async () => (await db.query("select read_published_capture_page($1) as data", [slug])).rows[0].data;
    const event = async kind => (await db.query("select record_capture_event($1,$2) as ok", [slug,kind])).rows[0].ok;
    const totals = async org => (await db.query("select read_capture_totals($1) as data", [org])).rows[0].data;
    await identity("authenticated", owner);
    assert.equal((await db.query("select location from organization_business_profiles")).rows[0].location, "Endereço existente");
    await change(a,"approve",0,1);
    await assert.rejects(change(a,"publish",1,1,slug), { code: "22023" });
    await db.query("update organization_business_profiles set whatsapp_number='+5511999990000' where organization_id=$1", [a]);
    await assert.rejects(change(a,"publish",1,2,slug), { code: "22023" });
    await change(a,"approve",1,2);
    await assert.rejects(change(a,"publish",2,2,"login"), { code: "23514" });
    await change(a,"publish",2,2,slug);
    assert.deepEqual(Object.keys(await read()).sort(), ["business_name","hours","location","services","whatsapp_message","whatsapp_number"]);
    await db.query("update organization_business_profiles set services='Mudança sem aprovação' where organization_id=$1", [a]);
    assert.equal((await read()).services, "Manutenção");
    await change(a,"approve",3,3);
    assert.equal((await read()).services, "Manutenção");
    await assert.rejects(change(a,"publish",3,3,slug), { code: "40001" });
    await change(a,"publish",4,3,slug);
    assert.equal((await read()).services, "Mudança sem aprovação");

    await identity("anon");
    assert.equal((await read()).business_name, "Oficina fictícia");
    await assert.rejects(db.query("select * from capture_pages"), { code: "42501" });
    await assert.rejects(event("visit"), { code: "42501" });
    await identity("service_role");
    assert.equal(await event("visit"), true);
    assert.equal(await event("visit"), true);
    assert.equal(await event("whatsapp_click"), true);
    await identity("authenticated", reader);
    assert.deepEqual(await totals(a), { visits:2, whatsapp_clicks:1 });
    await assert.rejects(change(a,"withdraw",5,3), { code: "42501" });
    await identity("authenticated", other);
    assert.equal((await db.query("select * from capture_pages where organization_id=$1", [a])).rows.length, 0);
    assert.equal((await db.query("select * from capture_daily_totals where organization_id=$1", [a])).rows.length, 0);
    for (const action of ["approve","publish","withdraw"]) {
      await assert.rejects(change(a,action,5,3,slug), { code: "42501" });
    }
    await db.query("insert into organization_business_profiles(organization_id,business_name,whatsapp_number) values($1,'Oficina B','+5511999990001')", [b]);
    await change(b,"approve",0,1);
    await assert.rejects(change(b,"publish",1,1,slug), { code: "23505" });

    await identity("authenticated", owner);
    await change(a,"withdraw",5,3);
    await identity("anon");
    assert.equal(await read(), null);
    await identity("service_role");
    assert.equal(await event("visit"), false);
    await identity("authenticated", owner);
    assert.deepEqual(await totals(a), { visits:2, whatsapp_clicks:1 });
    const { rows: [restored] } = await change(a,"publish",6,3,"p-"+"b".repeat(24));
    assert.equal(restored.slug, slug);
  } finally {
    await db.close();
  }
});
