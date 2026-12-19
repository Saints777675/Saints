import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";

const [ownerA, ownerB, receptionist, operator, generalOwner, generalMember] =
  Array.from({length:6}, (_, index) => `30000000-0000-4000-8000-00000000000${index+1}`);
const receptionEmail = "recepcao@saints.example";
const directory = new URL("../migrations/",import.meta.url);

test("estúdios: ativação e suporte auditados, convite restrito, isolamento e revogação", async () => {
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
    await db.query(`insert into auth.users values
      ($1,'dono.a@saints.example',now()),($2,'dono.b@saints.example',now()),($3,$7,null),
      ($4,'suporte@saints.example',now()),($5,'geral@saints.example',now()),($6,'membro@saints.example',now())`,
      [ownerA,ownerB,receptionist,operator,generalOwner,generalMember,receptionEmail]);
    await db.query(`insert into personal_workspaces(owner_id,name,display_name)
      values ($1,'Estúdio A','Dono A'),($2,'Estúdio B','Dono B'),($3,'Espaço geral','Dono geral')`,[ownerA,ownerB,generalOwner]);
    const {rows:orgs} = await db.query("select id,workspace_owner_id from organizations");
    const org = owner=>orgs.find(row=>row.workspace_owner_id===owner).id;
    const a = org(ownerA), b = org(ownerB), general = org(generalOwner);
    const enrolled=await db.query("select segment from organizations where id=$1",[a]);
    assert.equal(enrolled.rows[0].segment,"estetica_automotiva");
    await db.query("update organizations set segment=null where id in ($1,$2,$3)",[a,b,general]);
    await db.query("insert into saints_private.saints_operators values ($1)",[operator]);
    await db.query("insert into organization_members(organization_id,user_id,role) values ($1,$2,'member')",[general,generalMember]);
    await db.query("update organizations set plan='pro' where id=$1",[a]);
    for (const id of [a,b,general]) {
      await db.query("insert into organization_business_profiles(organization_id,business_name) values ($1,'Dados da empresa')",[id]);
    }
    async function identity(id) {
      await db.exec("reset role; set role authenticated");
      await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
    }
    async function value(sql, args) { return (await db.query(sql,args)).rows[0]?.value; }
    const activate = id => value("select manage_studio_access($1,'activate') value",[id]);
    const support = id => value("select manage_studio_access($1,'support','Orientação sobre o workspace') value",[id]);
    const team = id => value("select read_studio_team($1) value",[id]);
    const invite = (id,email) => value("select invite_studio_member($1,$2) value",[id,email]);
    const accept = token => value("select accept_studio_invite($1) value",[token]);
    const deactivate = (id,member) => value("select deactivate_studio_member($1,$2) value",[id,member]);

    await identity(ownerA);
    await assert.rejects(activate(a),{code:"42501"});
    await assert.rejects(support(a),{code:"42501"});
    await identity(operator);
    assert.equal((await activate(a)).segment,"estetica_automotiva");
    await activate(a);
    await activate(b);
    await assert.rejects(value("select manage_studio_access($1,'support','') value",[a]),{code:"22023"});
    assert.deepEqual(await support(a),{id:a,name:"Estúdio A",segment:"estetica_automotiva"});
    assert.equal((await db.query("select id from organizations where id=$1",[a])).rows.length,0);
    await assert.rejects(team(a),{code:"42501"});
    await identity(ownerA);
    assert.equal(await value("select plan value from organizations where id=$1",[a]),"pro");
    assert.equal((await team(a)).members[0].role,"owner");
    assert.equal((await db.query("select id from organizations where id=$1",[b])).rows.length,0);
    await assert.rejects(team(b),{code:"42501"});
    await assert.rejects(invite(b,receptionEmail),{code:"42501"});
    assert.equal(await deactivate(a,ownerA),false);
    const stale = await invite(a,receptionEmail);
    const token = await invite(a,receptionEmail.toUpperCase());
    assert.match(token,/^[0-9a-f]{64}$/);
    assert.equal((await team(a)).invitations.length,1);
    assert.equal(JSON.stringify(await team(a)).includes(token),false);
    await assert.rejects(db.query("select * from saints_private.organization_team_invites"),{code:"42501"});
    await identity(ownerB);
    await assert.rejects(accept(token),{code:"42501"});
    await db.query("insert into commercial_leads(organization_id,name) values($1,'Cliente B')",[b]);
    await identity(receptionist);
    await assert.rejects(accept(token),{code:"42501"});
    await db.exec("reset role");
    await db.query("update auth.users set email_confirmed_at=now() where id=$1",[receptionist]);
    await identity(receptionist);
    await assert.rejects(accept(stale),{code:"42501"});
    assert.equal(await accept(token),a);
    await assert.rejects(accept(token),{code:"42501"});
    await assert.rejects(team(a),{code:"42501"});
    await assert.rejects(invite(a,"outra@saints.example"),{code:"42501"});
    assert.equal((await db.query("select organization_id from organization_business_profiles")).rows.length,0);
    assert.equal((await db.query("update organization_business_profiles set business_name='Proibido' where organization_id=$1",[a])).affectedRows,0);
    assert.equal((await db.query("select id from commercial_leads where organization_id=$1",[b])).rows.length,0);
    assert.equal((await db.query("update commercial_leads set name='Proibido' where organization_id=$1",[b])).affectedRows,0);
    await assert.rejects(db.query("insert into commercial_leads(organization_id,name) values($1,'Proibido')",[b]),{code:"42501"});
    await db.query("insert into commercial_leads(organization_id,name,owner_id) values($1,'Cliente A',$2)",[a,receptionist]);
    await identity(ownerA);
    assert.equal((await db.query("select organization_id from organization_business_profiles")).rows.length,1);
    assert.equal((await team(a)).members.length,2);
    assert.equal(await deactivate(a,receptionist),true);
    assert.equal(await deactivate(a,receptionist),false);
    assert.equal(await value("select owner_id value from commercial_leads where organization_id=$1",[a]),null);
    await identity(receptionist);
    assert.equal((await db.query("select id from organizations")).rows.length,0);
    assert.equal((await db.query("select id from commercial_leads")).rows.length,0);
    await assert.rejects(db.query("insert into commercial_leads(organization_id,name) values($1,'Proibido')",[a]),{code:"42501"});
    await identity(generalMember);
    assert.equal((await db.query("select organization_id from organization_business_profiles")).rows.length,1);
    await db.exec("reset role; set role anon");
    await assert.rejects(accept(token),{code:"42501"});
    await db.exec("reset role");
    const {rows:events} = await db.query("select actor_id,action,reason,created_at from saints_private.organization_access_events where organization_id=$1 order by id",[a]);
    assert.deepEqual(events.map(row=>row.action),["activated","support_access","invited","invited","accepted","deactivated"]);
    assert.equal(events[1].actor_id,operator);
    assert.equal(events[1].reason,"Orientação sobre o workspace");
    assert.ok(events.every(row=>row.created_at instanceof Date));
  } finally {
    await db.close();
  }
});
