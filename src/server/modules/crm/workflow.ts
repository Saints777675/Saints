import "server-only";
import { z } from "zod";
import { ApiError, parse } from "@/server/core/api";
import { listOrganizations, organizationAccess } from "@/server/modules/organizations/access";

const ids=z.object({org:z.uuid(),model:z.uuid(),opportunity:z.uuid()});
const eventKind=z.enum(["complete","reschedule","won","lost","reopen"]);
const date=z.iso.date().refine(value=>value>="1900-01-01");
const followUp=z.object({kind:eventKind,date:date.nullable(),note:z.string().trim().max(500),request:z.uuid(),revision:z.int().positive()});
const offer=z.object({
  title:z.string().trim().min(1).max(120),
  scope:z.string().trim().min(1).max(1500),
  items:z.string().trim().min(1).max(1500),
  amount_cents:z.int().min(0).max(999999999),
  expires_on:date,
  terms:z.string().trim().min(1).max(1000),
});
const event=z.object({
  id:z.uuid(), opportunity_id:z.uuid(), actor_id:z.uuid().nullable(), actor_name:z.string().nullable(), kind:eventKind,
  note:z.string(), next_contact:date.nullable(), occurred_at:z.string(),
});
export type FollowUpEvent=z.infer<typeof event>;
export type Offer=z.infer<typeof offer>;

function check(error:{code:string}|null) {
  if(!error)return;
  if(error.code==="42501")throw new ApiError("forbidden");
  if(error.code==="P0002" || error.code==="23503")throw new ApiError("not_found");
  if(error.code==="40001" || error.code==="23505")throw new ApiError("conflict");
  if(error.code==="23514" || error.code==="22008")throw new ApiError("invalid");
  throw new ApiError("unavailable");
}

export async function recordFollowUp(target:unknown,input:unknown){
  const {org,model,opportunity}=parse(ids,target);
  const values=parse(followUp,input);
  const {client}=await organizationAccess(org,"write");
  const {error}=await client.rpc("record_crm_follow_up",{
    org,model,opportunity,request_id:values.request,expected_revision:values.revision,
    event_kind:values.kind,next_date:values.date,event_note:values.note,
  });
  check(error);
}

export async function openFollowUpControls(target:unknown){
  const {org,model,opportunity}=parse(ids,target);
  const {client}=await organizationAccess(org,"write");
  const {data,error}=await client.from("crm_opportunities").select("title,revision,outcome")
    .eq("organization_id",org).eq("crm_id",model).eq("id",opportunity).maybeSingle();
  check(error);
  if(!data)throw new ApiError("not_found");
  const details=parse(z.object({title:z.string(),revision:z.int().positive(),outcome:z.enum(["open","won","lost"])}),data);
  return {org,model,id:opportunity,title:details.title,revision:details.revision,closed:details.outcome!=="open",request:crypto.randomUUID()};
}

export async function modelWorkflow(org:string, model:string, selected?:string) {
  const {client,userId}=await organizationAccess(org,"read");
  const events=()=>client.from("crm_follow_up_events").select("id,opportunity_id,actor_id,actor_name,kind,note,next_contact,occurred_at")
    .eq("organization_id",org).eq("crm_id",model).order("occurred_at",{ascending:false}).order("id");
  const [history,focused]=await Promise.all([events().limit(120),selected?events().eq("opportunity_id",selected).limit(120):null]);
  check(history.error); if(focused)check(focused.error);
  const all=[...event.array().parse(focused?.data??[]),...event.array().parse(history.data)];
  return [...new Map(all.map(item=>[item.id,item])).values()].map(({actor_id,actor_name,...item})=>({
    ...item,actor:actor_id===userId?"Você":actor_name??(actor_id?"Integrante do workspace":"Conta removida"),
  }));
}

export async function offerChoices(){
  const orgs=(await listOrganizations()).filter(item=>item.role!=="viewer");
  const rows=await Promise.all(orgs.map(async org=>{
    const {client}=await organizationAccess(org.id,"write");
    const {data,error}=await client.from("crm_opportunities").select("id,crm_id,title")
      .eq("organization_id",org.id).order("updated_at",{ascending:false}).limit(30);
    check(error);
    return z.array(z.object({id:z.uuid(),crm_id:z.uuid(),title:z.string()})).parse(data).map(item=>({...item,org:org.id,workspace:org.name}));
  }));
  return rows.flat();
}

export async function openOffer(target:unknown,write=false){
  const {org,model,opportunity}=parse(ids,target);
  const {client}=await organizationAccess(org,write?"write":"read");
  const [item,saved]=await Promise.all([
    client.from("crm_opportunities").select("title").eq("organization_id",org).eq("crm_id",model).eq("id",opportunity).maybeSingle(),
    client.from("crm_offers").select("title,scope,items,amount_cents,expires_on,terms").eq("organization_id",org).eq("crm_id",model).eq("opportunity_id",opportunity).maybeSingle(),
  ]);
  check(item.error);check(saved.error);
  if(!item.data)throw new ApiError("not_found");
  return {title:z.string().parse(item.data.title),offer:saved.data?offer.parse(saved.data):null};
}

export async function saveOffer(target:unknown,input:unknown){
  const {org,model,opportunity}=parse(ids,target);
  const values=parse(offer,input);
  const {client}=await organizationAccess(org,"write");
  const updated=await client.from("crm_offers").update(values)
    .eq("organization_id",org).eq("crm_id",model).eq("opportunity_id",opportunity).select("id").maybeSingle();
  check(updated.error);
  if(!updated.data){
    const created=await client.from("crm_offers").insert({...values,organization_id:org,crm_id:model,opportunity_id:opportunity});
    check(created.error);
  }
}
