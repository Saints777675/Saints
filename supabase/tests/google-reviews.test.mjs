import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const ids = Array.from({ length: 12 }, (_, index) => `30000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`);
const [ownerA, ownerB, viewerA, memberA, key1, key2, key3, key4, key5] = ids;

const migrations = [
  "20261128015738_personal_workspaces",
  "20261128144510_organization_core",
  "20261128144512_organization_crm",
  "20261128150000_crm_opportunities",
  "20261128153000_crm_pilot_workflow",
  "20261203110000_follow_up_indexes",
  "20261204121808_workspace_experience",
  "20261204153000_commercial_ecosystem",
  "20261212161853_organization_essential_plan",
  "20261214120000_support_handoff",
  "20261214180000_support_quick_replies",
  "20261216150000_capture_pages",
  "20261216160000_google_reviews_engine",
];

const officialUrl = "https://g.page/r/OficinaExemplo123/review";
const placeIdUrl = "https://search.google.com/local/writereview?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4";

test("Motor de Avaliações no Google: allowlist, idempotência, intervalo mínimo, feedback paralelo e RLS", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role authenticated;
      create role anon;
      create role service_role;
      create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      grant usage on schema auth to authenticated;
    `);
    for (const file of migrations) {
      await db.exec(await readFile(new URL(`../migrations/${file}.sql`, import.meta.url), "utf8"));
    }

    await db.query("insert into auth.users values ($1),($2),($3),($4)", [ownerA, ownerB, viewerA, memberA]);
    await db.query(
      "insert into personal_workspaces(owner_id,name,display_name) values ($1,'Oficina Alfa','Ana'),($2,'Estúdio Beta','Bruno')",
      [ownerA, ownerB],
    );
    const orgs = (await db.query("select id, workspace_owner_id from organizations")).rows;
    const orgA = orgs.find(r => r.workspace_owner_id === ownerA).id;
    const orgB = orgs.find(r => r.workspace_owner_id === ownerB).id;
    await db.query("insert into organization_members(organization_id,user_id,role) values ($1,$2,'viewer'),($1,$3,'member')", [orgA, viewerA, memberA]);

    async function asUser(userId) {
      await db.exec("reset role; set role authenticated");
      await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId]);
    }

    await asUser(ownerA);

    // Reject invalid domains and enabling without URL
    await assert.rejects(
      db.query(
        "insert into organization_business_profiles(organization_id,business_name,google_review_url,google_reviews_enabled) values ($1,'Oficina Alfa','https://evil.example/review',true)",
        [orgA],
      ),
      { code: "23514" },
    );
    await assert.rejects(
      db.query(
        "insert into organization_business_profiles(organization_id,business_name,google_review_url,google_reviews_enabled) values ($1,'Oficina Alfa','',true)",
        [orgA],
      ),
      { code: "23514" },
    );
    await db.query(
      "insert into organization_business_profiles(organization_id,business_name,google_review_url,google_reviews_enabled,google_reviews_min_interval_days) values ($1,'Oficina Alfa',$2,true,30)",
      [orgA, officialUrl],
    );

    const cfg = { name: "Serviços", segment: "Serviços", goal: "", fields: ["Origem"], stages: ["Novo", "Fechado"], entities: ["Leads"], views: ["Kanban"], tasks: [], metrics: [] };
    const [{ id: crmA }] = (await db.query("insert into crm_configurations(organization_id,name,configuration) values ($1,'Serviços',$2) returning id", [orgA, cfg])).rows;
    const [{ id: contact1 }] = (await db.query("select create_commercial_contact($1,'Carla','','','Empresa 1',true) id", [orgA])).rows;
    const [{ id: contact2 }] = (await db.query("select create_commercial_contact($1,'Diego','','','Empresa 2',true) id", [orgA])).rows;

    const [{ id: dealOpen }] = (await db.query(
      "insert into crm_opportunities(organization_id,crm_id,title,contact,contact_id,stage) values ($1,$2,'Troca de filtro','Carla',$3,'Novo') returning id",
      [orgA, crmA, contact1],
    )).rows;
    const [{ id: dealWon1 }] = (await db.query(
      "insert into crm_opportunities(organization_id,crm_id,title,contact,contact_id,stage) values ($1,$2,'Revisão completa','Carla',$3,'Fechado') returning id",
      [orgA, crmA, contact1],
    )).rows;
    const [{ id: dealWon2SameContact }] = (await db.query(
      "insert into crm_opportunities(organization_id,crm_id,title,contact,contact_id,stage) values ($1,$2,'Alinhamento','Carla',$3,'Fechado') returning id",
      [orgA, crmA, contact1],
    )).rows;
    const [{ id: dealWonContact2 }] = (await db.query(
      "insert into crm_opportunities(organization_id,crm_id,title,contact,contact_id,stage) values ($1,$2,'Instalação','Diego',$3,'Fechado') returning id",
      [orgA, crmA, contact2],
    )).rows;

    await db.query("select public.record_crm_follow_up($1,$2,$3,$4,1,'won',null,'Fechado')", [orgA, crmA, dealWon1, ids[9]]);
    await db.query("select public.record_crm_follow_up($1,$2,$3,$4,1,'won',null,'Fechado')", [orgA, crmA, dealWon2SameContact, ids[10]]);
    await db.query("select public.record_crm_follow_up($1,$2,$3,$4,1,'won',null,'Fechado')", [orgA, crmA, dealWonContact2, ids[11]]);

    // Open deal cannot receive invite
    await assert.rejects(
      db.query("select create_google_review_invite($1,$2,$3,$4,'manual','sent','Olá, obrigado pelo atendimento!')", [orgA, crmA, dealOpen, key1]),
      { code: "23514" },
    );

    // Create invite in failed state, verify idempotency and single active invite per deal
    const inviteText = "Olá Carla, obrigado pelo atendimento na Oficina Alfa. Se quiser, conte como foi sua experiência: https://g.page/r/OficinaExemplo123/review";
    const { rows: [{ invite: failedInvite }] } = await db.query(
      "select create_google_review_invite($1,$2,$3,$4,'simulated','failed',$5,'Falha simulada de entrega') invite",
      [orgA, crmA, dealWon1, key1, inviteText],
    );
    assert.equal(failedInvite.status, "failed");
    assert.equal(failedInvite.failure_reason, "Falha simulada de entrega");

    // Concurrent/second operator replay with different key returns same invite without duplicating
    await asUser(memberA);
    const { rows: [{ invite: duplicateCheck }] } = await db.query(
      "select create_google_review_invite($1,$2,$3,$4,'manual','sent',$5) invite",
      [orgA, crmA, dealWon1, key2, inviteText],
    );
    assert.equal(duplicateCheck.id, failedInvite.id);
    assert.equal((await db.query("select count(*)::int c from google_review_invites where organization_id=$1", [orgA])).rows[0].c, 1);

    // Retry failed invite updates in place without duplicating
    const { rows: [{ updated }] } = await db.query(
      "select update_google_review_invite_status($1,$2,'sent','simulated','') updated",
      [orgA, failedInvite.id],
    );
    assert.equal(updated.id, failedInvite.id);
    assert.equal(updated.status, "sent");
    assert.equal(updated.failure_reason, "");

    // Second deal for the SAME contact within 30 days is blocked by minimum interval
    await assert.rejects(
      db.query("select create_google_review_invite($1,$2,$3,$4,'manual','sent',$5)", [orgA, crmA, dealWon2SameContact, key3, inviteText]),
      { code: "23514" },
    );

    // Cancel pending invite and check opt-out on contact2
    const { rows: [{ invite: pendingInvite }] } = await db.query(
      "select create_google_review_invite($1,$2,$3,$4,'manual','pending',$5) invite",
      [orgA, crmA, dealWonContact2, key4, inviteText],
    );
    assert.equal(pendingInvite.status, "pending");
    await db.query("select update_google_review_invite_status($1,$2,'cancelled')", [orgA, pendingInvite.id]);
    await db.query("select set_google_review_opt_out($1,$2,true,'Cliente pediu para não receber')", [orgA, contact2]);
    await assert.rejects(
      db.query("select create_google_review_invite($1,$2,$3,$4,'manual','sent',$5)", [orgA, crmA, dealWonContact2, key5, inviteText]),
      { code: "23514" },
    );

    // Weekly snapshot
    const { rows: [{ snap }] } = await db.query(
      "select record_google_review_snapshot($1,date '2026-12-16',42,'Perfil da Empresa no Google') snap",
      [orgA],
    );
    assert.equal(snap.public_review_count, 42);

    // Anonymous click tracking & parallel private feedback (without blocking public link)
    await db.exec("reset role; set role anon");
    const landing = (await db.query("select read_google_review_landing($1) landing", [failedInvite.public_token])).rows[0].landing;
    assert.equal(landing.business_name, "Oficina Alfa");
    assert.equal(landing.destination_url, officialUrl);
    assert.equal(landing.feedback_submitted, false);

    const fb = (await db.query(
      "select submit_google_review_private_feedback($1,'Atendimento','Demorou um pouco na recepção, mas resolveu bem.') fb",
      [failedInvite.public_token],
    )).rows[0].fb;
    assert.equal(fb.saved, true);
    assert.equal(fb.destination_url, officialUrl);

    const destination = (await db.query("select resolve_google_review_click($1) dest", [failedInvite.public_token])).rows[0].dest;
    assert.equal(destination, officialUrl);
    assert.equal((await db.query("select resolve_google_review_click($1) dest", [pendingInvite.public_token])).rows[0].dest, null);
    await assert.rejects(db.query("select * from google_review_invites"), { code: "42501" });

    // Viewer cannot create invites, opt-out, or delete history
    await asUser(viewerA);
    assert.equal((await db.query("select id from google_review_invites")).rows.length, 2);
    assert.equal((await db.query("select id from google_review_private_feedback")).rows.length, 1);
    await assert.rejects(
      db.query("select delete_contact_review_history($1,$2)", [orgA, contact1]),
      { code: "42501" },
    );

    // Organization B is completely isolated
    await asUser(ownerB);
    assert.equal((await db.query("select * from google_review_invites")).rows.length, 0);
    assert.equal((await db.query("select * from google_review_private_feedback")).rows.length, 0);
    assert.equal((await db.query("select * from google_review_snapshots")).rows.length, 0);
    await assert.rejects(
      db.query("select update_google_review_invite_status($1,$2,'cancelled')", [orgA, failedInvite.id]),
      { code: "42501" },
    );
    await db.query(
      "insert into organization_business_profiles(organization_id,business_name,google_review_url,google_reviews_enabled) values ($1,'Estúdio Beta',$2,true)",
      [orgB, placeIdUrl],
    );

    // Owner A can delete contact history, member A cannot
    await asUser(memberA);
    await assert.rejects(db.query("select delete_contact_review_history($1,$2)", [orgA, contact1]), { code: "42501" });
    await asUser(ownerA);
    const removed = (await db.query("select delete_contact_review_history($1,$2) removed", [orgA, contact1])).rows[0].removed;
    assert.equal(removed, 1);
    assert.equal((await db.query("select * from google_review_private_feedback")).rows.length, 0);
  } finally {
    await db.close();
  }
});
