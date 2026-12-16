import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const ids = Array.from({length:8},(_,index)=>`20000000-0000-4000-8000-${String(index+1).padStart(12,"0")}`);
const [owner,other,viewer,leadKey,draftKey,nextKey,wrongKey,leadAgain]=ids;
const files=["20261128015738_personal_workspaces","20261128144510_organization_core","20261128144512_organization_crm","20261128150000_crm_opportunities","20261128153000_crm_pilot_workflow","20261203110000_follow_up_indexes","20261204121808_workspace_experience","20261204153000_commercial_ecosystem"];
const draft={title:"Site institucional",scope:"Páginas e identidade de exemplo",items:"Desenho\nEntrega",terms:"Prazo a combinar",brand:"Agência Horizonte",client_name:"Joana",amount_cents:129900,discount_cents:10000,expires_on:"2027-01-01",logo:""};

test("vendas da agência: conversão, revisões, aprovação, privacidade e auditoria",async t=>{
  const db=new PGlite();
  try{
    await db.exec(`create role authenticated; create role anon; create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      grant usage on schema auth to authenticated;`);
    for(const migration of files)await db.exec(await readFile(new URL(`../migrations/${migration}.sql`,import.meta.url),"utf8"));
    await db.query("insert into auth.users values($1),($2),($3)",[owner,other,viewer]);
    await db.query("insert into personal_workspaces(owner_id,name,display_name) values($1,'Agência Horizonte','Horizonte'),($2,'Empresa separada','Outra equipe')",[owner,other]);
    const account=(await db.query("select id,workspace_owner_id from organizations")).rows;
    const org=account.find(row=>row.workspace_owner_id===owner).id;
    const second=account.find(row=>row.workspace_owner_id===other).id;
    await db.query("insert into organization_members(organization_id,user_id,role) values($1,$2,'viewer')",[org,viewer]);
    async function identity(accountId){
      await db.exec("reset role; set role authenticated");
      await db.query("select set_config('request.jwt.claim.sub',$1,false)",[accountId]);
    }
    await identity(owner);
    const configuration={name:"Sites",segment:"Agência",goal:"Vender sites",fields:["Canal"],stages:["Novo","Proposta","Fechado"],entities:["Leads"],views:["Kanban"],tasks:[],metrics:[]};
    const [{id:funnel}]=(await db.query("insert into crm_configurations(organization_id,name,configuration) values($1,'Sites',$2) returning id",[org,configuration])).rows;
    const [{id:lead}]=(await db.query("insert into commercial_leads(organization_id,request_id,name,email,company,source,status,next_contact,next_action) values($1,$2,'Joana','joana@example.org','Fictícia','Indicação','qualified','2026-12-07','Revisar proposta') returning id",[org,leadKey])).rows;
    await assert.rejects(db.query("insert into commercial_leads(organization_id,request_id,name,email) values($1,$2,'Outra','JOANA@example.org')",[org,leadAgain]),{code:"23505"});
    const batch=[{name:"Joana",email:"joana@example.org",company:"Fictícia",phone:"",source:"CSV",segment:"",location:"",website:"",linkedin:"",tags:[]},{name:"Ana",email:"",company:"Outro negócio",phone:"",source:"CSV",segment:"",location:"",website:"",linkedin:"",tags:["sites"]}];
    assert.equal((await db.query("select import_commercial_leads($1,$2) value",[org,JSON.stringify(batch)])).rows[0].value,1);
    assert.equal((await db.query("select import_commercial_leads($1,$2) value",[org,JSON.stringify(batch)])).rows[0].value,0);
    await assert.rejects(db.query("select convert_commercial_lead($1,$2,$3,'Inválida')",[org,lead,funnel]),{code:"23514"});
    assert.equal((await db.query("select * from commercial_contacts")).rows.length,0);
    const [{id:deal}]=(await db.query("select convert_commercial_lead($1,$2,$3,'Novo') id",[org,lead,funnel])).rows;
    assert.equal((await db.query("select convert_commercial_lead($1,$2,$3,'Novo') id",[org,lead,funnel])).rows[0].id,deal);
    const [{id:contact}]=(await db.query("select id from commercial_contacts where email='joana@example.org'")).rows;
    const [{id:anotherContact}]=(await db.query("select create_commercial_contact($1,'Maria','maria@example.org','','Fictícia',false) id",[org])).rows;
    assert.notEqual(anotherContact,contact);
    assert.equal((await db.query("select distinct company_id from commercial_contacts")).rows.length,1);
    await assert.rejects(db.query("update crm_opportunities set custom_fields=$1 where id=$2",[{Extra:"X"},deal]),{code:"23514"});
    const [{revision}]=(await db.query("update crm_opportunities set stage='Proposta', custom_fields=$1 where id=$2 returning revision",[{Canal:"Indicação"},deal])).rows;
    await assert.rejects(db.query("update crm_configurations set configuration=$1 where id=$2",[{...configuration,stages:["Novo","Fechado"]},funnel]),{code:"23514"});
    const [{updated}]=(await db.query("select bulk_commercial_deals($1,$2,null,true) updated",[org,JSON.stringify([{id:deal,revision}])])).rows;
    assert.equal(updated,1);
    await assert.rejects(db.query("select bulk_commercial_deals($1,$2,null,false)",[org,JSON.stringify([{id:deal,revision}])]),{code:"40001"});
    await db.query("update crm_opportunities set archived_at=null where id=$1",[deal]);
    await db.query("select record_commercial_activity($1,'lead',$2,'response','Briefing recebido')",[org,lead]);
    const save="select save_commercial_document($1,$2,$3,$4,'proposal',$5,$6,$7) id";
    const [{id:document}]=(await db.query(save,[org,null,deal,null,draft,null,draftKey])).rows;
    assert.equal((await db.query(save,[org,null,deal,null,draft,null,draftKey])).rows[0].id,document);
    await assert.rejects(db.query(save,[org,null,deal,null,{...draft,amount_cents:150000},null,draftKey]),{code:"23505"});
    await db.query(save,[org,document,null,null,{...draft,title:"Site institucional revisado"},1,nextKey]);
    await db.query(save,[org,document,null,null,{...draft,title:"Site institucional revisado"},1,nextKey]);
    await assert.rejects(db.query(save,[org,document,null,null,draft,1,wrongKey]),{code:"40001"});
    await assert.rejects(db.query("select approve_commercial_proposal($1,$2,1)",[org,document]),{code:"40001"});

    // Simulate an incomplete draft written before the validation migration.
    const validationMigration=await readFile(new URL("../migrations/20261205165000_commercial_proposal_validation.sql",import.meta.url),"utf8");
    await db.query(save,[org,document,null,null,{...draft,scope:"   "},2,wrongKey]);
    await db.exec("reset role");
    await db.exec(validationMigration);
    await identity(owner);
    await assert.rejects(db.query("select approve_commercial_proposal($1,$2,3)",[org,document]),{code:"23514"});
    assert.equal((await db.query("select outcome from crm_opportunities where id=$1",[deal])).rows[0].outcome,"open");
    for(const incomplete of [{...draft,scope:"   "},{...draft,items:""},{...draft,terms:""},{...draft,expires_on:null}]){
      await assert.rejects(db.query(save,[org,document,null,null,incomplete,3,leadKey]),{code:"23514"});
    }
    await db.query(save,[org,document,null,null,{...draft,title:"Site institucional finalizado"},3,leadKey]);
    const finalApproval="select approve_commercial_proposal($1,$2,4) id";
    await db.query("update commercial_contacts set archived_at=now() where id=$1",[contact]);
    await assert.rejects(db.query(finalApproval,[org,document]),{code:"23514"});
    await db.query("update commercial_contacts set archived_at=null where id=$1",[contact]);
    assert.equal((await db.query(finalApproval,[org,document])).rows[0].id,contact);
    assert.equal((await db.query(finalApproval,[org,document])).rows[0].id,contact);
    assert.equal((await db.query("select outcome from crm_opportunities where id=$1",[deal])).rows[0].outcome,"won");
    assert.equal((await db.query("select id from commercial_contacts where customer_at is not null")).rows[0].id,contact);
    assert.equal((await db.query("select event_id from workspace_notifications")).rows.length,1);
    const versions=(await db.query("select snapshot from commercial_document_versions order by version")).rows;
    assert.equal(versions.length,4);
    assert.equal(versions[0].snapshot.title,draft.title);
    assert.equal(versions[1].snapshot.title,"Site institucional revisado");
    assert.equal((await db.query("select id from commercial_activities where kind='proposal_approved'")).rows.length,1);
    await assert.rejects(db.query("delete from crm_configurations where id=$1",[funnel]),{code:"23514"});
    await assert.rejects(db.query("update commercial_document_versions set snapshot='{}'::jsonb"),{code:"42501"});
    assert.deepEqual((await db.query("select kind from workspace_search($1,'joana','customer',0)",[org])).rows,[{kind:"customer"}]);
    await db.query("insert into commercial_leads(organization_id,name,email) select $1,'Lead de teste '||n,'lead'||n||'@example.org' from generate_series(1,2000) n",[org]);
    const start=performance.now();
    const first=(await db.query("select id from commercial_leads where organization_id=$1 order by created_at desc,id limit 25",[org])).rows;
    const following=(await db.query("select id from commercial_leads where organization_id=$1 order by created_at desc,id limit 25 offset 25",[org])).rows;
    assert.equal(new Set([...first,...following].map(row=>row.id)).size,50);
    t.diagnostic(`Duas páginas de 25 registros em base de 2.002 leads fictícios: ${Math.round(performance.now()-start)} ms no PostgreSQL embarcado.`);
    await identity(viewer);
    assert.equal((await db.query("select id from commercial_documents")).rows.length,1);
    await assert.rejects(db.query(finalApproval,[org,document]),{code:"42501"});
    assert.equal((await db.query("update commercial_leads set name='Não autorizado' where id=$1",[lead])).affectedRows,0);
    await identity(other);
    for(const table of ["commercial_leads","commercial_contacts","commercial_companies","commercial_activities","commercial_documents","commercial_document_versions"])assert.equal((await db.query(`select * from ${table}`)).rows.length,0);
    await assert.rejects(db.query(finalApproval,[second,document]),{code:"P0002"});
    await assert.rejects(db.query("select convert_commercial_lead($1,$2,$3,'Novo')",[second,lead,funnel]),{code:"P0002"});
    await assert.rejects(db.query(save,[second,null,deal,null,draft,null,wrongKey]),{code:"P0002"});
    await t.test("prévia privada exige revisão, mantém procedência e isola duas organizações", async () => {
      await db.exec("reset role; create role service_role");
      await db.exec(await readFile(new URL("../migrations/20261215143000_commercial_prospect_previews.sql", import.meta.url), "utf8"));
      await identity(owner);
      const create = `insert into commercial_prospect_previews
        (organization_id,lead_id,source,source_url,import_state)
        values ($1,$2,'instagram','https://www.instagram.com/empresa.exemplo/',$3) returning id,status`;
      const simulation = `select id,status from create_simulated_prospect_preview(
        $1,$2,$3,'instagram','https://www.instagram.com/empresa.exemplo/','2026-12-15',$4,array['business_name','services'])`;
      const imported = { business_name: "Empresa fictícia", services: "Manutenção de exemplo" };
      await assert.rejects(db.query(create, [org, lead, "simulated"]), { code: "42501" });
      await assert.rejects(db.query(simulation, [org, lead, owner, imported]), { code: "42501" });
      await db.exec("reset role; set role service_role");
      await assert.rejects(db.query(simulation, [org, lead, other, imported]), { code: "42501" });
      const { rows: [preview] } = await db.query(simulation, [org, lead, owner, imported]);
      assert.equal(preview.status, "draft");
      await identity(owner);
      await assert.rejects(db.query(create, [org, lead, "disabled"]), { code: "23505" });
      await assert.rejects(db.query("update commercial_prospect_previews set advanced_to_pilot=true"), { code: "23514" });
      await identity(viewer);
      assert.equal((await db.query("select id from commercial_prospect_previews")).rows.length, 0);
      await identity(owner);
      const review = "update commercial_prospect_previews set status='reviewed',business_name='Nome revisado' where id=$1 returning *";
      const { rows: [reviewed] } = await db.query(review, [preview.id]);
      assert.equal(reviewed.status, "reviewed");
      assert.equal(reviewed.reviewed_by, owner);
      assert.ok(reviewed.preparation_seconds >= 0);
      assert.equal(reviewed.mode, "imported");
      assert.deepEqual(reviewed.sourced_fields, ["services"]);
      await assert.rejects(db.query("update commercial_prospect_previews set hours='Texto editado'"), { code: "23514" });
      assert.equal((await db.query("update commercial_prospect_previews set advanced_to_pilot=true returning advanced_to_pilot")).rows[0].advanced_to_pilot, true);
      await identity(viewer);
      assert.equal((await db.query("select id from commercial_prospect_previews")).rows.length, 1);
      assert.equal((await db.query("delete from commercial_prospect_previews where id=$1", [preview.id])).affectedRows, 0);
      await identity(other);
      assert.equal((await db.query("select id from commercial_prospect_previews where id=$1", [preview.id])).rows.length, 0);
      assert.equal((await db.query("update commercial_prospect_previews set advanced_to_pilot=false where id=$1", [preview.id])).affectedRows, 0);
      assert.equal((await db.query("delete from commercial_prospect_previews where id=$1", [preview.id])).affectedRows, 0);
      await assert.rejects(db.query(create, [second, lead, "disabled"]), { code: "23503" });
      await assert.rejects(db.query(create, [org, lead, "disabled"]), { code: "42501" });
      await db.exec("reset role; set role anon");
      await assert.rejects(db.query("select id from commercial_prospect_previews"), { code: "42501" });
      await identity(owner);
      assert.equal((await db.query("delete from commercial_prospect_previews where id=$1", [preview.id])).affectedRows, 1);
      assert.equal((await db.query("select id from commercial_prospect_previews")).rows.length, 0);
      await db.query("update commercial_leads set archived_at=now() where id=$1", [lead]);
      await assert.rejects(db.query(create, [org, lead, "disabled"]), { code: "23503" });
      await db.query("update commercial_leads set archived_at=null where id=$1", [lead]);
      await db.query(`insert into commercial_prospect_previews (organization_id,lead_id,source,source_url,import_state)
        values ($1,$2,'maps','https://maps.app.goo.gl/Exemplo123','unavailable')`, [org, lead]);
      await assert.rejects(db.query("update commercial_prospect_previews set status='reviewed'"), { code: "23514" });
      const { rows: [manual] } = await db.query("update commercial_prospect_previews set status='reviewed',business_name='Empresa manual' returning mode");
      assert.equal(manual.mode, "manual");
    });
    await db.exec("reset role; set role anon");
    await assert.rejects(db.query("select * from commercial_documents"),{code:"42501"});
    await db.exec("reset role");
    await db.query("delete from organizations where id=$1",[org]);
    assert.equal((await db.query("select * from commercial_documents")).rows.length,0);
    assert.equal((await db.query("select * from commercial_prospect_previews")).rows.length,0);
  } finally {await db.close();}
});
