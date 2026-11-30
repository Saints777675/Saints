import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

test("RLS e cotas da Saints IA isolam históricos e protegem o proprietário", async () => {
  const db = new PGlite();
  const first = "10000000-0000-4000-8000-000000000001";
  const second = "10000000-0000-4000-8000-000000000002";
  const request = "20000000-0000-4000-8000-000000000001";
  const assume = async (id) => db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
  try {
    await db.exec(`
      create role authenticated;
      create role anon;
      create schema auth;
      create schema saints_private;
      revoke all on schema saints_private from public;
      grant usage on schema saints_private, auth to authenticated;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
    `);
    await db.query("insert into auth.users values ($1),($2)", [first, second]);
    const file = new URL("../migrations/20261130105521_saints_ai_history.sql", import.meta.url);
    await db.exec(await readFile(file, "utf8"));
    await db.exec("set role authenticated");
    await assume(first);
    await assert.rejects(db.exec("insert into ai_conversations(title) values ('Sem opt-in')"), { code: "42501" });
    await db.exec("insert into ai_preferences(history_enabled,memory_enabled) values (true,true)");
    const [{ id }] = (await db.query("insert into ai_conversations(title) values ('Conversa própria') returning id")).rows;
    await db.query("insert into ai_messages(conversation_id,turn_id,role,content) values ($1,$2,'user','Pergunta'),($1,$2,'assistant','Resposta')", [id, request]);
    const reserve = async key => (await db.query("select public.reserve_ai_request($1) as result", [key])).rows[0].result;
    assert.equal(await reserve(request), "accepted");
    assert.equal(await reserve(request), "duplicate");
    for (let number = 2; number <= 5; number++) {
      assert.equal(await reserve("20000000-0000-4000-8000-00000000000" + number), "accepted");
    }
    assert.equal(await reserve("20000000-0000-4000-8000-000000000006"), "limited");
    await assert.rejects(db.exec("select * from saints_private.ai_rate_limits"), { code: "42501" });
    await assert.rejects(db.query("update ai_conversations set user_id=$1", [second]), { code: "42501" });
    await assume(second);
    await db.exec("insert into ai_preferences(history_enabled) values (true)");
    assert.equal((await db.query("select * from ai_conversations")).rows.length, 0);
    assert.equal((await db.query("select * from ai_messages")).rows.length, 0);
    assert.equal((await db.query("delete from ai_conversations where id=$1", [id])).affectedRows, 0);
    await assert.rejects(db.query("insert into ai_messages(conversation_id,turn_id,role,content) values ($1,$2,'user','Outro')", [id, request]), { code: "42501" });
    assert.equal(await reserve(request), "accepted");
    await assume(first);
    await db.exec("update ai_preferences set history_enabled=false,memory_enabled=false");
    await assert.rejects(db.query("insert into ai_messages(conversation_id,turn_id,role,content) values ($1,$2,'user','Pausado')", [id, request]), { code: "42501" });
    assert.equal((await db.query("delete from ai_conversations where id=$1", [id])).affectedRows, 1);
    assert.equal((await db.query("select * from ai_messages")).rows.length, 0);
    await db.exec("reset role; set role anon");
    await assert.rejects(db.exec("select * from ai_conversations"), { code: "42501" });
    await assert.rejects(db.query("select public.reserve_ai_request($1)", [request]), { code: "42501" });
  } finally {
    await db.close();
  }
});
