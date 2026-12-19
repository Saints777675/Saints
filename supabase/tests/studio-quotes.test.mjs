import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";

const migrations = new URL("../migrations/",import.meta.url);

test("orçamentos versionados isolam estúdios, calculam totais e aceitam uma decisão por documento",async()=>{
  const db=new PGlite({ extensions: { btree_gist } });
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
      $$;
      grant usage on schema auth to authenticated;`);
    for (const file of (await readdir(migrations)).filter(path=>path.endsWith(".sql")).sort()) {
      await db.exec(await readFile(new URL(file,migrations),"utf8"));
    }
    const [owner,outsider,desk]=Array.from({length:3},()=>randomUUID());
    await db.query("insert into auth.users(id) values($1),($2),($3)",[owner,outsider,desk]);
    await db.query(`insert into personal_workspaces(owner_id,name,display_name)
      values($1,'Aurora fictícia','Dono'),($2,'Linha fictícia','Outro')`,[owner,outsider]);
    const organizations=(await db.query("update organizations set segment='estetica_automotiva',time_zone='America/Sao_Paulo' returning id,workspace_owner_id")).rows;
    const a=organizations.find(row=>row.workspace_owner_id===owner).id;
    const b=organizations.find(row=>row.workspace_owner_id===outsider).id;
    await db.query("insert into organization_members(organization_id,user_id,role) values($1,$2,'member')",[a,desk]);
    async function first(sql,params=[]) {return (await db.query(sql,params)).rows[0];}
    async function identity(id) {
      await db.exec("reset role; set role authenticated");
      await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
    }
    async function studio(org) {
      const {id:contact}=await first(`insert into commercial_contacts(organization_id,name,phone)
        values($1,'Cliente fictício','27999990000') returning id`,[org]);
      const {id:asset}=await first(`insert into customer_assets(organization_id,contact_id,brand,model,identifier)
        values($1,$2,'Fiat','Uno','ABC1D23') returning id`,[org,contact]);
      const {id:service}=await first(`insert into organization_service_catalog(organization_id,name,duration_value,duration_unit,base_price_cents)
        values($1,'Polimento',2,'hours',5000) returning id`,[org]);
      return {contact,asset,service};
    }
    const studioA=await studio(a);
    const studioB=await studio(b);
    const validity=(await first("select (current_date+10)::text as date")).date;
    const line={service:studioA.service,description:"Aplicação em duas etapas",quantity:3,unit_cents:12345};
    const save=(org,options={})=>first(`select save_studio_quote($1,$2,$3,$4,$5,$6,$7,$8,$9) as id`,[
      org,options.id??null,options.version??null,options.request??randomUUID(),options.contact??studioA.contact,
      options.asset??studioA.asset,options.title??"Orçamento fictício",validity,JSON.stringify(options.lines??[line]),
    ]);
    const issue=(org,id,version)=>first("select issue_studio_quote_link($1,$2,$3) as link",[org,id,version]);
    const row=id=>first("select * from studio_quote_listing where id=$1",[id]);
    const read=token=>first("select read_studio_quote_link($1) as quote",[token]);
    const decide=(token,decision)=>first("select decide_studio_quote_link($1,$2) as result",[token,decision]);

    await identity(desk);
    await assert.rejects(save(a,{asset:studioB.asset}),{code:"P0002"});
    await assert.rejects(save(a,{lines:[{...line,service:studioB.service}]}),{code:"P0002"});
    await assert.rejects(save(a,{lines:[{...line,unit_cents:999999999}]}),{code:"23514"});
    await assert.rejects(save(a,{lines:[{...line,total_cents:1}]}),{code:"23514"});
    await assert.rejects(save(b),{code:"42501"});
    const request=randomUUID();
    const {id}=await save(a,{request});
    assert.equal((await save(a,{request})).id,id);
    assert.equal((await row(id)).total_cents,37035);
    assert.equal((await row(id)).status,"draft");
    await assert.rejects(save(a,{request,lines:[{...line,quantity:1}]}),{code:"23505"});
    const edit=randomUUID();
    await save(a,{id,version:1,request:edit,lines:[{...line,quantity:2}]});
    assert.equal((await save(a,{id,version:1,request:edit,lines:[{...line,quantity:2}]})).id,id);
    assert.equal((await row(id)).total_cents,24690);
    assert.equal((await row(id)).current_version,2);
    const {id:second}=await save(a,{title:"Orçamento de outro veículo"});
    const {id:expires}=await save(a,{title:"Orçamento com validade encerrada"});
    const {link:{token}}=await issue(a,id,2);
    const {link:{token:duplicateLink}}=await issue(a,id,2);
    const {link:{token:otherToken}}=await issue(a,second,1);
    const {link:{token:expiredToken}}=await issue(a,expires,1);
    assert.notEqual(token,duplicateLink);
    assert.match(token,/^[a-f0-9]{64}$/u);
    assert.equal((await row(id)).status,"sent");
    const date=(await first("select (quote_expires_at at time zone 'America/Sao_Paulo')::date::text as boundary from commercial_documents where id=$1",[id])).boundary;
    assert.equal(date,(await first("select ($1::date+1)::text as boundary",[validity])).boundary);
    await assert.rejects(save(a,{id,version:2}),{code:"40001"});
    await assert.rejects(first("select save_commercial_document($1,$2,null,null,'quote','{}',2,$3)",[a,id,randomUUID()]),{code:"P0002"});

    await identity(outsider);
    assert.equal(await row(id),undefined);
    await assert.rejects(issue(a,id,2),{code:"42501"});
    await assert.rejects(issue(b,id,2),{code:"P0002"});

    await db.exec("reset role");
    await db.query("update commercial_documents set quote_sent_at=clock_timestamp()-interval '2 days',quote_expires_at=clock_timestamp()-interval '1 day' where id=$1",[expires]);
    const hash=createHash("sha256").update(token).digest("hex");
    assert.deepEqual(await first("select encode(token_hash,'hex') as hash from saints_private.commercial_quote_links where token_hash=decode($1,'hex')",[hash]),{hash});
    await db.exec("set role anon");
    await assert.rejects(row(id),{code:"42501"});
    assert.equal((await read(hash)).quote,null);
    assert.equal((await read("f".repeat(64))).quote,null);
    const {quote:publicQuote}=await read(token);
    assert.deepEqual(Object.keys(publicQuote).sort(),["expires_on","lines","status","studio","total_cents","vehicle"]);
    assert.deepEqual(Object.keys(publicQuote.lines[0]).sort(),["description","name","quantity","unit_cents"]);
    assert.equal(publicQuote.total_cents,24690);
    assert.equal((await read(otherToken)).quote.total_cents,37035);
    assert.equal((await read(expiredToken)).quote.status,"expired");
    assert.equal((await decide(expiredToken,"approved")).result.error,"quote_expired");
    const settled=await Promise.all([decide(token,"approved"),decide(duplicateLink,"declined")]);
    assert.equal(settled.filter(entry=>!entry.result.error).length,1);
    assert.equal(settled.filter(entry=>entry.result.error==="quote_decided").length,1);
    assert.equal((await decide(token,"declined")).result.error,"quote_decided");
    assert.equal((await read(otherToken)).quote.status,"sent");
    await identity(owner);
    const recorded=await row(id);
    assert.ok(recorded.quote_decided_at instanceof Date);
    assert.equal(recorded.status,settled.find(entry=>!entry.result.error).result.status);
    assert.equal((await first("select approved_version from commercial_documents where id=$1",[id])).approved_version,
      recorded.status==="approved"?2:null);
    await db.exec("reset role");
    await db.query("update saints_private.commercial_quote_links set rate_count=60,rate_since=clock_timestamp() where token_hash=decode($1,'hex')",[hash]);
    await db.exec("set role anon");
    await assert.rejects(read(token),{code:"P0429"});
  } finally {await db.close();}
});
