import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";

const directory = new URL("../migrations/",import.meta.url);

test("ativos do cliente: busca, placas por estúdio, vínculos e isolamento", async () => {
  const db = new PGlite({ extensions: { btree_gist } });
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth;
      create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
      $$;
      grant usage on schema auth to authenticated;
    `);
    for (const name of (await readdir(directory)).filter(name=>name.endsWith(".sql")).sort()) {
      await db.exec(await readFile(new URL(name,directory),"utf8"));
    }
    const [ownerA,ownerB,desk,viewer,unsegmented] = Array.from({length:5},()=>randomUUID());
    await db.query("insert into auth.users(id) values($1),($2),($3),($4),($5)",[ownerA,ownerB,desk,viewer,unsegmented]);
    await db.query(`insert into personal_workspaces(owner_id,name,display_name)
      values ($1,'Estúdio Alfa','Dono A'),($2,'Estúdio Beta','Dono B'),($3,'Espaço geral','Dono C')`,[ownerA,ownerB,unsegmented]);
    const {rows:organizations} = await db.query("select id,workspace_owner_id from organizations");
    const studio = owner=>organizations.find(row=>row.workspace_owner_id===owner).id;
    const a=studio(ownerA), b=studio(ownerB), general=studio(unsegmented);
    await db.query("update organizations set segment='estetica_automotiva' where id in ($1,$2)",[a,b]);
    await db.query("insert into organization_members(organization_id,user_id,role) values($1,$2,'member'),($1,$3,'viewer')",[a,desk,viewer]);

    async function identity(id) {
      await db.exec("reset role; set role authenticated");
      await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
    }
    const createContact = async (org,name,phone)=>(await db.query(
      "select create_commercial_contact($1,$2,'',$3,'',true) as id",[org,name,phone],
    )).rows[0].id;
    const link = (org,contact,plate)=>db.query(
      "insert into customer_assets(organization_id,contact_id,identifier,brand,model) values($1,$2,$3,'Fiat','Uno') returning id",
      [org,contact,plate],
    );
    const search = async (org,term,offset=0,limit=26)=>(await db.query(
      "select id from search_vehicle_contacts($1,$2,false,false,true,null,$3,$4)",[org,term,offset,limit],
    )).rows.map(row=>row.id);

    await identity(ownerB);
    const personB = await createContact(b,"Pessoa do Estúdio Beta","(27) 98888-4567");
    await link(b,personB,"ABC1D23");
    await identity(desk);
    const personA = await createContact(a,"Ana Ferreira","(27) 99999-1234");
    const second = await createContact(a,"Ana Paula","+55 (27) 98888-4321");
    await link(a,personA,"ABC1D23");
    await link(a,personA,"XYZ1234");
    assert.deepEqual(await search(a,"ana ferr"),[personA]);
    assert.deepEqual(await search(a,"Ana",1,1),[second]);
    for (const term of ["(27) 99999-1234","27999991234","+55 (27) 99999-1234","abc-1d23","ABC1D23","xyz-1234","XYZ1234"]) {
      assert.deepEqual(await search(a,term),[personA],term);
    }
    assert.deepEqual(await search(a,"27988884321"),[second]);
    assert.equal((await db.query("select id from customer_assets where contact_id=$1",[personA])).rows.length,2);
    await assert.rejects(link(a,second,"ABC1D23"),{code:"23505"});
    await assert.rejects(link(a,second,"abc-1d23"),{code:"23514"});
    await assert.rejects(link(a,personB,"MIX1234"),{code:"42501"});
    await assert.rejects(link(b,personB,"NEW1D25"),{code:"42501"});
    assert.deepEqual(await search(b,"ABC1D23"),[]);
    assert.equal((await db.query("select id from commercial_contacts where organization_id=$1",[b])).rows.length,0);
    assert.equal((await db.query("select id from customer_assets where organization_id=$1",[b])).rows.length,0);
    assert.equal((await db.query("update commercial_contacts set name='Indevido' where id=$1",[personB])).affectedRows,0);
    await identity(viewer);
    assert.deepEqual(await search(a,"abc-1d23"),[personA]);
    await assert.rejects(link(a,personA,"FOR1B22"),{code:"42501"});
    await identity(unsegmented);
    const generalContact = await createContact(general,"Cliente geral","27999991234");
    await assert.rejects(link(general,generalContact,"FOR1B22"),{code:"42501"});
    assert.deepEqual(await search(general,"Cliente"),[]);
    await db.exec("reset role; set role anon");
    await assert.rejects(search(a,"ana"),{code:"42501"});
    await db.exec("reset role");
    await assert.rejects(link(a,personB,"MIX1234"),{code:"23503"});
    assert.equal((await db.query("select id from customer_assets where identifier='ABC1D23'")).rows.length,2);
  } finally {
    await db.close();
  }
});
