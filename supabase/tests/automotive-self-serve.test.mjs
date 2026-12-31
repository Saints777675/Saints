import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("espaços existentes com dono passam ao segmento automotivo sem atribuir acesso a terceiros", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create table public.organizations(id int primary key, workspace_owner_id int not null, segment text);
      create table public.organization_members(organization_id int not null, user_id int not null, role text not null);
      insert into public.organizations values (1, 10, null), (2, 20, null), (3, 30, 'estetica_automotiva');
      insert into public.organization_members values (1, 10, 'owner'), (2, 99, 'owner'), (3, 30, 'owner');
    `);
    const migration = await readFile(new URL("../migrations/20261231120000_automotive_self_serve.sql", import.meta.url), "utf8");
    await db.exec(migration);
    await db.exec(migration);
    const { rows } = await db.query("select id, segment from public.organizations order by id");
    assert.deepEqual(rows, [
      { id: 1, segment: "estetica_automotiva" },
      { id: 2, segment: null },
      { id: 3, segment: "estetica_automotiva" },
    ]);
  } finally {
    await db.close();
  }
});
