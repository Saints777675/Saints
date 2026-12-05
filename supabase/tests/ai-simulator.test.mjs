import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const organization = "10000000-0000-4000-8000-000000000001";
const another = "10000000-0000-4000-8000-000000000002";
const owner = "20000000-0000-4000-8000-000000000001";
const otherOwner = "20000000-0000-4000-8000-000000000002";
const admin = "20000000-0000-4000-8000-000000000003";
const member = "20000000-0000-4000-8000-000000000004";
const viewer = "20000000-0000-4000-8000-000000000005";

test("a telemetria privada contabiliza uma empresa após salvar e simular no próprio escopo", async t => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema auth;
    create schema saints_private;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema auth to authenticated;
    create table public.organizations (id uuid primary key);
    create table public.organization_members (organization_id uuid, user_id uuid, role text not null);
    grant select on public.organization_members to authenticated;
  `);
  await db.exec(await readFile(new URL("../migrations/20261212161853_organization_essential_plan.sql", import.meta.url), "utf8"));
  await db.query("insert into organizations values ($1), ($2)", [organization, another]);
  await db.query(`
    insert into organization_members values ($1, $3, 'owner'), ($2, $4, 'owner'),
      ($1, $5, 'admin'), ($1, $6, 'member'), ($1, $7, 'viewer')
  `, [organization, another, owner, otherOwner, admin, member, viewer]);
  await db.query("insert into organization_business_profiles (organization_id, business_name) values ($1, 'Empresa A')", [organization]);
  await db.exec(await readFile(new URL("../migrations/20261213160000_ai_simulator_adoption.sql", import.meta.url), "utf8"));

  async function login(user) {
    await db.exec("reset role; set role authenticated");
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
  }
  const record = "select record_ai_simulator_use($1) as recorded";
  await db.exec("set role anon");
  await assert.rejects(db.query(record, [organization]), { code: "42501" });

  for (const user of [otherOwner, member, viewer]) {
    await login(user);
    await assert.rejects(db.query(record, [organization]), { code: "42501" });
    await assert.rejects(db.query("select * from saints_private.organization_ai_simulator_adoption"), { code: "42501" });
  }
  await login(owner);
  assert.deepEqual((await db.query(record, [organization])).rows, [{ recorded: false }]);
  await db.query("update organization_business_profiles set hours = '' where organization_id = $1", [organization]);
  assert.deepEqual((await db.query(record, [organization])).rows, [{ recorded: false }]);

  await db.query("update organization_business_profiles set hours = $2, services = $3 where organization_id = $1",
    [organization, "Segunda a sexta até 19h", "Visita técnica custa R$ 185"]);
  await login(admin);
  assert.deepEqual((await db.query(record, [organization])).rows, [{ recorded: true }]);
  assert.deepEqual((await db.query(record, [organization])).rows, [{ recorded: false }]);
  await assert.rejects(db.query(record, [another]), { code: "42501" });

  await login(otherOwner);
  await db.query("insert into organization_business_profiles (organization_id, business_name) values ($1, 'Empresa B')", [another]);
  await db.exec("reset role");
  const { rows } = await db.query(`
    select count(*)::int as saved, count(first_simulated_at)::int as simulated
    from saints_private.organization_ai_simulator_adoption
  `);
  assert.deepEqual(rows, [{ saved: 2, simulated: 1 }]);
});
