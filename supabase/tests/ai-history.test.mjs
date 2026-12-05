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
    await db.exec(await readFile(new URL("../migrations/20261203150000_ai_projects.sql", import.meta.url), "utf8"));
    await db.exec(await readFile(new URL("../migrations/20261203213000_ai_personalization.sql", import.meta.url), "utf8"));
    await db.exec(await readFile(new URL("../migrations/20261203213500_ai_monthly_reservations.sql", import.meta.url), "utf8"));
    await db.exec(await readFile(new URL("../migrations/20261203214000_ai_feedback.sql", import.meta.url), "utf8"));
    await db.exec("set role authenticated");
    await assume(first);
    await assert.rejects(db.exec("insert into ai_conversations(title) values ('Sem opt-in')"), { code: "42501" });
    await db.exec("insert into ai_preferences(history_enabled,memory_enabled) values (true,true)");
    const [{ id }] = (await db.query("insert into ai_conversations(title) values ('Conversa própria') returning id")).rows;
    await db.query("insert into ai_messages(conversation_id,turn_id,role,content) values ($1,$2,'user','Pergunta'),($1,$2,'assistant','Resposta')", [id, request]);
    await db.query("insert into ai_feedback(conversation_id,turn_id,useful) values ($1,$2,true)",[id,request]);
    await assert.rejects(db.query("insert into ai_feedback(conversation_id,turn_id,useful) values ($1,$2,true)",
      [id,"20000000-0000-4000-8000-000000000099"]),{code:"23503"});
    const project = "30000000-0000-4000-8000-000000000001";
    const secondProject = "30000000-0000-4000-8000-000000000002";
    const links = [{conversation:id, project}];
    const importProjects = async (projects, associations, confirm) =>
      (await db.query("select import_ai_projects($1::jsonb,$2::jsonb,$3) as result",
        [JSON.stringify(projects),JSON.stringify(associations),confirm])).rows[0].result;
    const projects = [{id:project,title:"Projeto da primeira conta"}];
    const pending = {projects:1,links:1,existing:0,conflicts:0};
    assert.deepEqual(await importProjects(projects,links,false), pending);
    assert.equal((await db.query("select * from ai_projects")).rows.length, 0);
    assert.deepEqual(await importProjects(projects,links,true), pending);
    assert.deepEqual(await importProjects(projects,links,true), {projects:0,links:0,existing:2,conflicts:0});
    assert.deepEqual(await importProjects([{id:secondProject,title:"Projeto alternativo"}],
      [{conversation:id,project:secondProject}],true), {projects:1,links:0,existing:0,conflicts:1});
    assert.equal((await db.query("select project_id from ai_conversations where id=$1",[id])).rows[0].project_id,project);
    await assert.rejects(db.exec("insert into ai_memories(category,content) values ('preference','Resumos')"), {code:"42501"});
    await db.exec("insert into ai_profiles(memory_enabled,mode) values (true,'analyst')");
    const {rows:[{id:memory}]}=await db.query(
      "insert into ai_memories(project_id,category,content) values ($1,'project','Resumos semanais') returning id", [project]
    );
    await assert.rejects(db.query(
      "insert into ai_memories(project_id,category,content) values ($1,'project','resumos semanais')", [project]
    ), {code:"23505"});
    await db.exec("update ai_profiles set memory_enabled=false");
    assert.equal((await db.query("select * from ai_memories")).rows.length, 1);
    await assert.rejects(db.exec("insert into ai_memories(category,content) values ('objective','Desativado')"), {code:"42501"});
    assert.deepEqual(await importProjects([{id:project,title:"Outro nome"}],links,false), {projects:0,links:0,existing:0,conflicts:2});
    const createdAt = (await db.query("select created_at from ai_conversations")).rows[0].created_at;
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
    assert.equal((await db.query("select * from ai_feedback")).rows.length, 0);
    assert.equal((await db.query("select * from ai_projects")).rows.length, 0);
    assert.equal((await db.query("select * from ai_profiles")).rows.length, 0);
    assert.equal((await db.query("select * from ai_memories")).rows.length, 0);
    assert.equal((await db.query("delete from ai_memories where id=$1",[memory])).affectedRows, 0);
    assert.equal((await db.query("update ai_memories set content='Alheia' where id=$1",[memory])).affectedRows, 0);
    assert.equal((await db.query("update ai_conversations set project_id=null where id=$1",[id])).affectedRows,0);
    assert.deepEqual(await importProjects(projects,links,true), {projects:1,links:0,existing:0,conflicts:1});
    await assert.rejects(db.query("insert into ai_projects(user_id,title) values($1,'Outro titular')",[first]), {code:"42501"});
    assert.equal((await db.query("delete from ai_conversations where id=$1", [id])).affectedRows, 0);
    await assert.rejects(db.query("insert into ai_messages(conversation_id,turn_id,role,content) values ($1,$2,'user','Outro')", [id, request]), { code: "42501" });
    assert.equal(await reserve(request), "accepted");
    await assume(first);
    await db.exec("reset role");
    await db.query("update saints_private.ai_rate_limits set created_at=now()-interval '2 days' where user_id=$1", [first]);
    await db.query("insert into saints_private.ai_rate_limits(user_id,request_id,created_at) " +
      "select $1,gen_random_uuid(),now()-interval '2 days' from generate_series(1,295)", [first]);
    await db.exec("set role authenticated");
    assert.equal(await reserve("20000000-0000-4000-8000-000000000007"), "limited");
    assert.equal((await db.query("delete from ai_memories where id=$1",[memory])).affectedRows, 1);
    assert.deepEqual((await db.query("select created_at from ai_conversations")).rows[0].created_at,createdAt);
    await db.exec("update ai_preferences set history_enabled=false,memory_enabled=false");
    await assert.rejects(db.query("insert into ai_messages(conversation_id,turn_id,role,content) values ($1,$2,'user','Pausado')", [id, request]), { code: "42501" });
    assert.equal((await db.query("delete from ai_conversations where id=$1", [id])).affectedRows, 1);
    assert.equal((await db.query("select * from ai_messages")).rows.length, 0);
    assert.equal((await db.query("select * from ai_feedback")).rows.length, 0);
    await db.exec("reset role; set role anon");
    await assert.rejects(db.exec("select * from ai_conversations"), { code: "42501" });
    await assert.rejects(db.exec("select * from ai_projects"), { code: "42501" });
    await assert.rejects(db.exec("select * from ai_memories"), { code: "42501" });
    await assert.rejects(db.exec("select import_ai_projects('[]','[]',true)"), { code: "42501" });
    await assert.rejects(db.query("select public.reserve_ai_request($1)", [request]), { code: "42501" });
  } finally {
    await db.close();
  }
});
