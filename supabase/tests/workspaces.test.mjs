import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("PostgreSQL RLS protege workspaces com duas contas e acesso anônimo",async()=>{
 const db=new PGlite();
 const alice="10000000-0000-4000-8000-000000000001",bob="10000000-0000-4000-8000-000000000002",viewer="10000000-0000-4000-8000-000000000003";
 try{
  await db.exec(`
   create role authenticated;
   create role anon;
   create schema auth;
   create table auth.users(id uuid primary key);
   create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
   $$;
   grant usage on schema auth to authenticated;
  `);
  await db.query("insert into auth.users values ($1),($2),($3)",[alice,bob,viewer]);
  await db.exec(await readFile(new URL("../migrations/20261128015738_personal_workspaces.sql",import.meta.url),"utf8"));
  await db.exec(await readFile(new URL("../migrations/20261128022259_workspace_feedback.sql",import.meta.url),"utf8"));
  await db.exec("set role authenticated");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[alice]);
  await db.query("insert into personal_workspaces (name,display_name) values ($1,$2)",["Equipe A","Pessoa A"]);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[bob]);
  assert.equal((await db.query("select * from personal_workspaces")).rows.length,0);
  assert.equal((await db.query("update personal_workspaces set name=$1 where owner_id=$2",["Outro",alice])).affectedRows,0);
  await assert.rejects(db.query("insert into personal_workspaces (owner_id,name,display_name) values ($1,$2,$2)",[alice,"Outro"]),{code:"42501"});
  await db.query("insert into personal_workspaces (name,display_name) values ($1,$2)",["Equipe B","Pessoa B"]);
  await db.query("update personal_workspaces set name=$1 where owner_id=$2",["Equipe de Bob",bob]);
  assert.deepEqual((await db.query("select name from personal_workspaces")).rows,[{name:"Equipe de Bob"}]);
  await assert.rejects(db.query("update personal_workspaces set owner_id=$1",[alice]),{code:"42501"});
  const message = "Feedback fictício da conta de teste";
  await db.query("insert into workspace_feedback (category, rating, message) values ($1,$2,$3)",["Deixar comentário",5,message]);
  await assert.rejects(db.query("insert into workspace_feedback (owner_id,category,message) values ($1,$2,$3)",[alice,"Deixar comentário",message]),{code:"42501"});
  await assert.rejects(db.query("insert into workspace_feedback (category,rating,message) values ($1,$2,$3)",["Deixar comentário",0,message]),{code:"23514"});
  await assert.rejects(db.query("select * from workspace_feedback"),{code:"42501"});
  await db.exec("reset role; set role anon");
  await assert.rejects(db.query("select * from personal_workspaces"),{code:"42501"});
  await assert.rejects(db.query("insert into workspace_feedback (category,message) values ($1,$2)",["Deixar comentário",message]),{code:"42501"});
  await db.exec("reset role");
  assert.deepEqual((await db.query("select owner_id from workspace_feedback")).rows,[{owner_id:bob}]);

  await db.exec(await readFile(new URL("../migrations/20261128144510_organization_core.sql",import.meta.url),"utf8"));
  await db.exec(await readFile(new URL("../migrations/20261128144512_organization_crm.sql",import.meta.url),"utf8"));
  const organizations=(await db.query("select id,workspace_owner_id from organizations")).rows;
  assert.equal(organizations.length,2);
  const id=organizations.find(row=>row.workspace_owner_id===alice).id;
  const otherId=organizations.find(row=>row.workspace_owner_id===bob).id;
  await db.query("insert into organization_members (organization_id,user_id,role) values ($1,$2,'viewer')",[id,viewer]);
  await db.exec("set role authenticated");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[alice]);
  assert.deepEqual((await db.query("select id from organizations")).rows,[{id}]);
  const contract={name:"Modelo",segment:"Serviços",goal:"",fields:["Contato"],stages:["Lead"],entities:["Contatos"],views:["Lista"],tasks:[],metrics:[]};
  const created=await db.query("insert into crm_configurations (organization_id,name,configuration) values ($1,$2,$3) returning id,revision",[id,contract.name,contract]);
  const record=created.rows[0].id;
  assert.equal(created.rows[0].revision,1);
  await assert.rejects(db.query("insert into crm_configurations (organization_id,name,configuration) values ($1,$2,$3)",[id,contract.name,contract]),{code:"23505"});
  for(const fields of [[], [123], Array.from({length:9},(_,i)=>"Campo "+i)]){
   await assert.rejects(db.query("insert into crm_configurations (organization_id,name,configuration) values ($1,$2,$3)",[id,"Inválido",{...contract,name:"Inválido",fields}]),{code:"23514"});
  }
  await db.query("update personal_workspaces set name=$1 where owner_id=$2",["Equipe renomeada",alice]);
  assert.deepEqual((await db.query("select name from organizations")).rows,[{name:"Equipe renomeada"}]);
  assert.deepEqual((await db.query("update crm_configurations set configuration=$1 where id=$2 and revision=1 returning revision",[contract,record])).rows,[{revision:2}]);
  assert.equal((await db.query("update crm_configurations set configuration=$1 where id=$2 and revision=1",[contract,record])).affectedRows,0);
  await assert.rejects(db.query("update crm_configurations set organization_id=$1 where id=$2",[otherId,record]),{code:"42501"});
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[bob]);
  assert.equal((await db.query("select id from crm_configurations")).rows.length,0);
  assert.equal((await db.query("delete from crm_configurations where id=$1",[record])).affectedRows,0);
  await assert.rejects(db.query("insert into crm_configurations (organization_id,name,configuration) values ($1,$2,$3)",[id,contract.name,contract]),{code:"42501"});
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[viewer]);
  assert.deepEqual((await db.query("select id from crm_configurations")).rows,[{id:record}]);
  await assert.rejects(db.query("update organization_members set role='owner' where user_id=$1",[viewer]),{code:"42501"});
  assert.equal((await db.query("update crm_configurations set configuration=$1 where id=$2",[contract,record])).affectedRows,0);
  assert.equal((await db.query("delete from crm_configurations where id=$1",[record])).affectedRows,0);
  await db.exec("reset role; set role anon");
  await assert.rejects(db.query("select id from crm_configurations"),{code:"42501"});
 }finally{await db.close();}
});
