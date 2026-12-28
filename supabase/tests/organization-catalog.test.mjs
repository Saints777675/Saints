import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";

const directory = new URL("../migrations/",import.meta.url);

test("catálogos mantêm duração, centavos, histórico e permissões isoladas por estúdio",async()=>{
  const db = new PGlite({ extensions: { btree_gist } });
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth;
      create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
      $$;
      grant usage on schema auth to authenticated;
    `);
    for (const name of (await readdir(directory)).filter(name=>name.endsWith(".sql")).sort()) {
      await db.exec(await readFile(new URL(name,directory),"utf8"));
    }
    const [ownerA,ownerB,desk,generalOwner] = Array.from({length:4},()=>randomUUID());
    await db.query("insert into auth.users(id) values($1),($2),($3),($4)",[ownerA,ownerB,desk,generalOwner]);
    await db.query(`insert into personal_workspaces(owner_id,name,display_name)
      values($1,'Estúdio A','Dono A'),($2,'Estúdio B','Dono B'),($3,'Geral','Dono G')`,[ownerA,ownerB,generalOwner]);
    const {rows} = await db.query("select id,workspace_owner_id from organizations");
    const orgOf = account=>rows.find(row=>row.workspace_owner_id===account).id;
    const a=orgOf(ownerA), b=orgOf(ownerB), general=orgOf(generalOwner);
    await db.query("update organizations set segment=null where id=$1",[general]);
    await db.query("insert into organization_members(organization_id,user_id,role) values($1,$2,'member')",[a,desk]);
    async function identity(id) {
      await db.exec("reset role; set role authenticated");
      await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
    }
    const service = (org,name,duration,unit,price)=>db.query(
      "insert into organization_service_catalog(organization_id,name,duration_value,duration_unit,base_price_cents) values($1,$2,$3,$4,$5) returning *",
      [org,name,duration,unit,price],
    );
    const box = (org,name,order)=>db.query(
      "insert into organization_schedulable_resources(organization_id,name,display_order) values($1,$2,$3) returning *",[org,name,order],
    );
    const services = org=>db.query("select name,active from organization_service_catalog where organization_id=$1 order by name",[org]);
    const boxes = org=>db.query("select name,active from organization_schedulable_resources where organization_id=$1 order by display_order,name",[org]);

    await identity(ownerA);
    const original = (await service(a,"Vitrificação",2,"days",129990)).rows[0];
    const resource = (await box(a,"Box de acabamento",20)).rows[0];
    await service(a,"Lavagem técnica",1.5,"hours",18050);
    await box(a,"Box de lavagem",10);
    assert.equal(original.duration_value,"2");
    assert.equal(original.base_price_cents,129990);
    assert.equal(original.is_package,false);
    assert.equal(original.package_items,"");
    assert.equal(original.price_hatch_cents,null);
    assert.equal(original.price_sedan_cents,null);
    assert.equal(original.price_suv_cents,null);
    assert.equal(original.price_picape_cents,null);

    const pkg = (await db.query(
      `insert into organization_service_catalog(
        organization_id,name,duration_value,duration_unit,base_price_cents,
        is_package,package_items,price_hatch_cents,price_sedan_cents,price_suv_cents,price_picape_cents
      ) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning *`,
      [a,"Combo Brilho 9H",2,"days",185000,true,"Lavagem técnica + Polimento + Vitrificação 9H",165000,185000,215000,245000],
    )).rows[0];
    assert.equal(pkg.is_package,true);
    assert.equal(pkg.package_items,"Lavagem técnica + Polimento + Vitrificação 9H");
    assert.equal(pkg.price_hatch_cents,165000);
    assert.equal(pkg.price_sedan_cents,185000);
    assert.equal(pkg.price_suv_cents,215000);
    assert.equal(pkg.price_picape_cents,245000);

    assert.deepEqual((await boxes(a)).rows.map(row=>row.name),["Box de lavagem","Box de acabamento"]);
    await assert.rejects(service(a,"vitrificação",1,"hours",1),{code:"23505"});
    await assert.rejects(service(a,"Inválido",0,"days",1),{code:"23514"});
    await assert.rejects(service(a,"Inválido",0.123,"hours",1),{code:"23514"});
    await assert.rejects(service(a,"Inválido",1,"hours",-1),{code:"23514"});
    await assert.rejects(service(a,"Inválido",1,"hours",1000000000),{code:"23514"});
    await assert.rejects(service(a,"Inválido",1,"hours",123.45),{code:"22P02"});
    await assert.rejects(db.query(
      "insert into organization_service_catalog(organization_id,name,duration_value,duration_unit,base_price_cents,package_items) values($1,'Pacote grande',1,'hours',1000,$2)",
      [a,"x".repeat(401)],
    ),{code:"23514"});
    for (const col of ["price_hatch_cents","price_sedan_cents","price_suv_cents","price_picape_cents"]) {
      await assert.rejects(db.query(
        `insert into organization_service_catalog(organization_id,name,duration_value,duration_unit,base_price_cents,${col}) values($1,$2,1,'hours',1000,-1)`,
        [a,`Negativo ${col}`],
      ),{code:"23514"});
      await assert.rejects(db.query(
        `insert into organization_service_catalog(organization_id,name,duration_value,duration_unit,base_price_cents,${col}) values($1,$2,1,'hours',1000,1000000000)`,
        [a,`Excesso ${col}`],
      ),{code:"23514"});
      await assert.rejects(db.query(
        `insert into organization_service_catalog(organization_id,name,duration_value,duration_unit,base_price_cents,${col}) values($1,$2,1,'hours',1000,$3)`,
        [a,`Float ${col}`,123.45],
      ),{code:"22P02"});
    }
    await assert.rejects(box(a,"Inválido",-1),{code:"23514"});
    const snapshot = {
      title:"Orçamento demonstração",scope:"Aplicação de proteção",items:original.name,terms:"Prazo de dois dias",
      brand:"Estúdio A",client_name:"Cliente de teste",amount_cents:original.base_price_cents,
      discount_cents:0,expires_on:"2027-01-28",logo:"",
    };
    const {rows:[document]} = await db.query(
      "select save_commercial_document($1,null,null,null,'quote',$2,null,$3) as id",[a,snapshot,randomUUID()],
    );
    const edit = await db.query(`update organization_service_catalog
      set name='Vitrificação premium',base_price_cents=199990,is_package=true,package_items='Proteção atualizada',price_hatch_cents=179990,active=false,revision=2
      where organization_id=$1 and id=$2 and revision=1 returning id`,[a,original.id]);
    assert.equal(edit.rows[0].id,original.id);
    assert.equal((await db.query(`update organization_service_catalog set active=true,revision=2
      where organization_id=$1 and id=$2 and revision=1`,[a,original.id])).affectedRows,0);
    await db.query("update organization_schedulable_resources set description='Área de secagem',active=false where id=$1",[resource.id]);
    assert.deepEqual((await services(a)).rows.find(row=>row.name==="Vitrificação premium"),{name:"Vitrificação premium",active:false});
    assert.equal((await boxes(a)).rows.find(row=>row.name==="Box de acabamento").active,false);
    const saved = (await db.query("select snapshot from commercial_document_versions where organization_id=$1 and document_id=$2",[a,document.id])).rows[0].snapshot;
    assert.equal(saved.items,original.name);
    assert.equal(saved.amount_cents,original.base_price_cents);
    for (const table of ["organization_service_catalog","organization_schedulable_resources"]) {
      await assert.rejects(db.query(`delete from ${table} where organization_id=$1`,[a]),{code:"42501"});
    }

    await identity(ownerB);
    await service(b,"Vitrificação",3,"days",240000);
    await box(b,"Box de acabamento",3);
    for (const list of [services,boxes]) assert.deepEqual((await list(a)).rows,[]);
    assert.equal((await db.query("update organization_service_catalog set name='Indevido' where id=$1",[original.id])).affectedRows,0);
    await assert.rejects(box(a,"Indevido",3),{code:"42501"});

    await identity(desk);
    assert.deepEqual((await services(a)).rows,[{name:"Combo Brilho 9H",active:true},{name:"Lavagem técnica",active:true}]);
    const deskPkg = (await db.query("select is_package,package_items,price_hatch_cents,price_sedan_cents,price_suv_cents,price_picape_cents from organization_service_catalog where id=$1",[pkg.id])).rows[0];
    assert.deepEqual(deskPkg,{
      is_package:true,package_items:"Lavagem técnica + Polimento + Vitrificação 9H",
      price_hatch_cents:165000,price_sedan_cents:185000,price_suv_cents:215000,price_picape_cents:245000,
    });
    assert.deepEqual((await boxes(a)).rows,[{name:"Box de lavagem",active:true}]);
    assert.equal((await db.query("select snapshot from commercial_document_versions where document_id=$1",[document.id])).rows[0].snapshot.items,"Vitrificação");
    for (const list of [services,boxes]) assert.deepEqual((await list(b)).rows,[]);
    assert.equal((await db.query("update organization_schedulable_resources set active=false where organization_id=$1",[a])).affectedRows,0);
    await assert.rejects(service(a,"Indevido",1,"hours",0),{code:"42501"});
    await identity(generalOwner);
    await assert.rejects(service(general,"Sem piloto",1,"hours",0),{code:"42501"});
    await db.exec("reset role; set role anon");
    await assert.rejects(services(a),{code:"42501"});
  } finally {
    await db.close();
  }
});
