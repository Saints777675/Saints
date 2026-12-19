import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";

const alice = "10000000-0000-4000-8000-000000000001";
const bob = "10000000-0000-4000-8000-000000000002";
const viewer = "10000000-0000-4000-8000-000000000003";
const migrationDirectory = new URL("../migrations/", import.meta.url);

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
  const migrations = (await readdir(migrationDirectory)).filter(name => name.endsWith(".sql")).sort();
  for (const migration of migrations) {
    await db.exec(await readFile(new URL(migration, migrationDirectory), "utf8"));
  }
  await db.query("insert into auth.users values ($1), ($2), ($3)", [alice, bob, viewer]);
  await db.query(`
    insert into personal_workspaces (owner_id, name, display_name)
    values ($1, 'Empresa A', 'Alice'), ($2, 'Empresa B', 'Bob')
  `, [alice, bob]);
  const { rows } = await db.query("select id, workspace_owner_id from organizations");
  const org = rows.find(row => row.workspace_owner_id === alice).id;
  const otherOrg = rows.find(row => row.workspace_owner_id === bob).id;
  await db.query("insert into organization_members (organization_id, user_id, role) values ($1, $2, 'viewer')", [org, viewer]);

  async function asAuthenticated(userId) {
    await db.exec("reset role; set role authenticated");
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId]);
  }
  return { db, org, otherOrg, asAuthenticated };
}

const checkSql = "select record_whatsapp_check($1, $2, $3, $4) as outcome";
const alertSql = "select record_whatsapp_alert_result($1, $2, $3) as recorded";
const recoverySql = "select record_whatsapp_recovery($1, $2, $3) as recorded";
const readStateSql = "select organization_id, status, checked_at, simulated from connection_channel_states";

test("o monitor isola organizações e reserva as mutações ao processo servidor", async t => {
  const { db, org, otherOrg, asAuthenticated } = await setup(t);
  const now = new Date();
  await db.exec("set role service_role");
  const { incident_id: incident } = (await db.query(checkSql, [org, "disconnected", now, true])).rows[0].outcome;
  await db.query(checkSql, [otherOrg, "connected", now, true]);
  await assert.rejects(db.query(readStateSql), { code: "42501" });
  await assert.rejects(db.query(checkSql, [org, "invalid", now, true]), { code: "22023" });
  await assert.rejects(db.query(checkSql, ["10000000-0000-4000-8000-000000000004", "connected", now, true]), { code: "23503" });

  for (const user of [alice, viewer]) {
    await asAuthenticated(user);
    const { rows } = await db.query(readStateSql);
    assert.deepEqual(rows, [{ organization_id: org, status: "disconnected", checked_at: now, simulated: true }]);
    assert.deepEqual((await db.query(`${readStateSql} where organization_id = $1`, [otherOrg])).rows, []);
    await assert.rejects(db.query("select disconnected_since from connection_channel_states"), { code: "42501" });
    await assert.rejects(db.query("select * from saints_private.connection_incidents"), { code: "42501" });
    await assert.rejects(db.query("update connection_channel_states set status = 'connected'"), { code: "42501" });
    await assert.rejects(db.query(checkSql, [org, "connected", now, true]), { code: "42501" });
    await assert.rejects(db.query(alertSql, [org, incident, "sent"]), { code: "42501" });
    await assert.rejects(db.query(recoverySql, [org, incident, now]), { code: "42501" });
  }

  await asAuthenticated(bob);
  assert.deepEqual((await db.query(`${readStateSql} where organization_id = $1`, [org])).rows, []);
  assert.deepEqual((await db.query(readStateSql)).rows.map(row => row.organization_id), [otherOrg]);
  await db.exec("reset role; set role anon");
  await assert.rejects(db.query(readStateSql), { code: "42501" });
  await assert.rejects(db.query(checkSql, [org, "connected", now, true]), { code: "42501" });
});

test("o alerta exige queda contínua, é reivindicado uma vez e a retomada exige validação atual", async t => {
  const { db, org, otherOrg } = await setup(t);
  const base = Date.now() + 3_600_000;
  const at = minute => new Date(base + minute * 60_000);
  const check = async (minute, status = "disconnected", simulated = true) => (
    await db.query(checkSql, [org, status, at(minute), simulated])
  ).rows[0].outcome;
  const alert = async (organization, id, result) => (await db.query(alertSql, [organization, id, result])).rows[0].recorded;
  const recover = async (organization, id, minute) => (await db.query(recoverySql, [organization, id, at(minute)])).rows[0].recorded;
  await db.exec("set role service_role");

  const first = await check(0);
  assert.ok(first.incident_id);
  const incidentId = first.incident_id;
  const pending = { incident_id: incidentId, alert_claimed: false, probe_required: false };
  assert.deepEqual(first, pending);
  for (let minute = 1; minute < 7; minute++) assert.deepEqual(await check(minute), pending);
  assert.deepEqual(await check(7, "unknown"), pending);
  for (let minute = 8; minute <= 10; minute++) assert.deepEqual(await check(minute), pending);
  // The gap from minute ten to thirteen restarts the continuous interval again.
  for (let minute = 13; minute < 23; minute++) assert.deepEqual(await check(minute), pending);

  const duplicates = await Promise.all([check(23), check(23), check(24)]);
  assert.equal(duplicates.filter(outcome => outcome.alert_claimed).length, 1);
  assert.deepEqual(await check(22, "connected"), { incident_id: null, alert_claimed: false, probe_required: false });
  assert.equal(await alert(otherOrg, incidentId, "sent"), false);
  assert.equal(await alert(org, incidentId, "unknown"), true);
  assert.equal(await alert(org, incidentId, "sent"), false);
  assert.deepEqual(await check(25, "unknown"), pending);
  for (let minute = 26; minute <= 36; minute++) assert.deepEqual(await check(minute), pending);

  const confirmed = { incident_id: incidentId, alert_claimed: false, probe_required: true };
  assert.deepEqual(await check(37, "connected"), confirmed);
  await db.query(checkSql, [otherOrg, "connected", at(37), true]);
  assert.equal(await recover(otherOrg, incidentId, 37), false);
  assert.deepEqual(await check(38), pending);
  assert.equal(await recover(org, incidentId, 37), false);
  assert.deepEqual(await check(39, "connected"), confirmed);
  assert.equal(await recover(org, incidentId, 39), true);
  assert.equal(await recover(org, incidentId, 39), false);
  const simIncident = (await check(40)).incident_id;
  assert.notEqual(simIncident, incidentId);
  const realIncident = (await check(41, "disconnected", false)).incident_id;
  assert.notEqual(realIncident, simIncident);
  assert.deepEqual(await check(42, "connected", false), { incident_id: realIncident, alert_claimed: false, probe_required: true });
  assert.equal(await recover(org, simIncident, 42), false);

  await db.exec("reset role");
  const { rows } = await db.query(`
    select detected_at, alert_claimed_at, alert_result, recovered_at,
      recovery_duration_seconds::int as recovery_duration_seconds
    from saints_private.connection_incidents where organization_id = $1 and id = $2
  `, [org, incidentId]);
  assert.deepEqual(rows, [{
    detected_at: at(0), alert_claimed_at: at(23), alert_result: "unknown",
    recovered_at: at(39), recovery_duration_seconds: 2_340,
  }]);
});
