import { readFile,readdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";

const migrations=new URL("../supabase/migrations/",import.meta.url);
export async function seedPilotLocal() {
  const db=new PGlite({extensions:{btree_gist}});
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
      $$; grant usage on schema auth to authenticated;`);
    for(const file of (await readdir(migrations)).filter(name=>name.endsWith(".sql")).sort()) {
      await db.exec(await readFile(new URL(file,migrations),"utf8"));
    }
    const {rows:[{owner,other,operator}]}=await db.query("select gen_random_uuid() owner,gen_random_uuid() other,gen_random_uuid() operator");
    await db.query("insert into auth.users(id) values($1),($2),($3)",[owner,other,operator]);
    await db.query(`insert into personal_workspaces(owner_id,name,display_name)
      values($1,'Aurora · Demonstração','Dono fictício'),($2,'Brisa · Demonstração','Dono fictício')`,[owner,other]);
    const {rows:studios}=await db.query("update organizations set segment='estetica_automotiva' returning id,workspace_owner_id");
    await db.query("insert into saints_private.saints_operators(user_id) values($1)",[operator]);
    const org=studios.find(studio=>studio.workspace_owner_id===owner).id;
    await db.query(`with person as (
      insert into commercial_contacts(organization_id,name) values($1,'Cliente fictício') returning id
    ), car as (
      insert into customer_assets(organization_id,contact_id,brand,model,identifier)
        select $1,id,'Fiat','Uno','ABC1D23' from person returning id,contact_id
    ), box as (
      insert into organization_schedulable_resources(organization_id,name) values($1,'Box demonstração') returning id
    ), service as (
      insert into organization_service_catalog(organization_id,name,duration_value,duration_unit,base_price_cents)
        values($1,'Polimento fictício',1,'hours',10000) returning id
    )
    insert into organization_resource_reservations(organization_id,resource_id,kind,status,starts_at,ends_at,
      contact_id,asset_id,service_id,service_description,created_by,created_at)
    select $1,box.id,'reservation',samples.status,now()-samples.age,now()-samples.age+interval '1 hour',
      car.contact_id,car.id,service.id,'Demonstração',$2,now()-samples.age-interval '1 day'
    from car,box,service,(values ('no_show',interval '1 day'),('completed',interval '2 days'),
      ('cancelled',interval '3 days'),('rescheduled',interval '4 days'),('completed',interval '10 days')) samples(status,age)`,[org,owner]);
    await db.query("insert into saints_private.pilot_activity(organization_id,actor_id) values($1,$2),($1,$3)",[org,owner,operator]);
    const {rows:[reservation]}=await db.query(`select * from organization_resource_reservations
      where organization_id=$1 and status='completed' order by starts_at desc limit 1`,[org]);
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);
    const {rows:[{id:quote}]}=await db.query(`select save_studio_quote($1,null,null,gen_random_uuid(),$2,$3,
      'Orçamento demonstração',current_date+10,$4) id`,[org,reservation.contact_id,reservation.asset_id,
      JSON.stringify([{service:reservation.service_id,description:"Demonstração",quantity:1,unit_cents:10000}])]);
    await db.query(`update commercial_documents set quote_sent_at=now()-interval '2 hours',
      quote_decided_at=now()-interval '1 hour',quote_decision='approved',approved_version=current_version where id=$1`,[quote]);
    await db.query(`with attendance as (
      insert into organization_service_attendances(organization_id,reservation_id,resource_id,contact_id,asset_id,service_id,
        service_name,service_description,stage,arrived_at,started_at,ready_at,delivered_at,next_maintenance_on)
      select organization_id,id,resource_id,contact_id,asset_id,service_id,'Polimento','Demonstração','delivered',
        starts_at,starts_at,ends_at,ends_at,current_date from organization_resource_reservations where id=$1
      returning *
    ) insert into organization_maintenance_returns(organization_id,attendance_id,contact_id,asset_id,service_id,
      service_name,due_on,status,contacted_at,completed_at,generated_reservation)
      select organization_id,id,contact_id,asset_id,service_id,service_name,current_date,'completed',
        now()-interval '1 hour',now(),true from attendance`,[reservation.id]);
    return {db,org,owner,other,operator};
  } catch(error) { await db.close(); throw error; }
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const {db,operator}=await seedPilotLocal();
  try {
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[operator]);
    const {rows:[{metrics}]}=await db.query("select read_pilot_metrics(7) as metrics");
    console.log(JSON.stringify(metrics,null,2));
  } finally {await db.close();}
}
