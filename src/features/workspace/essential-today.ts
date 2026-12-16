import "server-only";
import { organizationAccess } from "@/server/modules/organizations/access";
<<<<<<< HEAD
import { workspaceDate } from "@/features/crm/follow-ups";
import { commercialUrl } from "@/features/commercial/contracts";
import type { FollowUp } from "./FollowUps";

export async function essentialToday(organization:string,timeZone:string) {
  const {client,organizationId}=await organizationAccess(organization,"read");
  const today=workspaceDate(timeZone);
  const open=()=>client.from("crm_opportunities").select("id,crm_id",{count:"exact"})
    .eq("organization_id",organizationId).eq("outcome","open").is("archived_at",null)
    .order("updated_at",{ascending:false}).order("id");
  const budget=()=>client.from("crm_opportunities").select("id,crm_id").eq("organization_id",organizationId);
  const [openBudgets,leadReturns,dealReturns,firstBudget,scheduledBudget,savedProposal]=await Promise.all([
    open().limit(1).maybeSingle(),
    client.from("commercial_leads").select("id,name,next_contact,converted:crm_opportunities()",{count:"exact"})
      .eq("organization_id",organizationId).is("archived_at",null).neq("status","disqualified")
      .is("converted",null).lte("next_contact",today).order("next_contact").order("id").limit(20),
    client.from("crm_opportunities").select("id",{count:"exact",head:true})
      .eq("organization_id",organizationId).eq("outcome","open").is("archived_at",null).lte("next_contact",today),
    budget().order("updated_at",{ascending:false}).order("id").limit(1).maybeSingle(),
    budget().not("next_contact","is",null).order("updated_at",{ascending:false}).order("id").limit(1).maybeSingle(),
    client.from("commercial_document_versions").select("document_id,commercial_documents!inner()")
      .eq("organization_id",organizationId).eq("commercial_documents.organization_id",organizationId)
      .in("commercial_documents.kind",["proposal","quote"])
      .filter("snapshot->>scope","match","[^[:space:]]")
      .filter("snapshot->>items","match","[^[:space:]]")
      .filter("snapshot->>terms","match","[^[:space:]]")
      .filter("snapshot->>expires_on","match","^[0-9]{4}-[0-9]{2}-[0-9]{2}$")
      .order("created_at",{ascending:false}).order("document_id").order("version",{ascending:false}).limit(1).maybeSingle(),
  ]);
  const count=(result:{count:number|null;error:unknown})=>result.error?null:result.count;
  const record=<T>(result:{data:T;error:unknown})=>result.error?undefined:result.data;
  const leadCount=count(leadReturns),dealCount=count(dealReturns);
  const items:FollowUp[]|null=leadReturns.error?null:(leadReturns.data??[]).map(lead=>({
    id:lead.id,title:lead.name,contact:"Lead",next_contact:lead.next_contact,today,
    href:commercialUrl(organizationId,"leads",{id:lead.id}),
  }));
  return {
    openBudgets:count(openBudgets),openBudget:record(openBudgets),
    returns:leadCount===null||dealCount===null?null:leadCount+dealCount,items,
    firstBudget:record(firstBudget),scheduledBudget:record(scheduledBudget),savedProposal:record(savedProposal),
=======
import { addCalendarDays, workspaceDate } from "@/features/crm/follow-ups";
import { commercialUrl } from "@/features/commercial/contracts";
import type { FollowUp } from "./FollowUps";

function startOfDate(date:string,timeZone:string) {
  const pivot=Date.parse(date+"T00:00:00Z")/1000;
  let low=pivot-86400,high=pivot+86400;
  while (low<high) {
    const mid=Math.floor((low+high)/2);
    if (workspaceDate(timeZone,new Date(mid*1000))<date) low=mid+1;
    else high=mid;
  }
  return new Date(low*1000).toISOString();
}

export async function essentialToday(organization:string,timeZone:string) {
  const {client}=await organizationAccess(organization,"read");
  const today=workspaceDate(timeZone);
  const daysFromMonday=(new Date(today+"T00:00:00Z").getUTCDay()+6)%7;
  const monday=addCalendarDays(today,-daysFromMonday);
  const dayStart=startOfDate(today,timeZone);
  const tomorrow=startOfDate(addCalendarDays(today,1),timeZone);
  const [leads,requests,leadReturns,dealReturns,proposals]=await Promise.all([
    client.from("commercial_leads").select("id",{count:"exact",head:true}).eq("organization_id",organization)
      .gte("created_at",dayStart).lt("created_at",tomorrow).is("archived_at",null),
    client.from("crm_opportunities").select("id",{count:"exact",head:true}).eq("organization_id",organization)
      .gte("created_at",dayStart).lt("created_at",tomorrow).is("archived_at",null).is("lead_id",null),
    client.from("commercial_leads").select("id,name,next_contact",{count:"exact"}).eq("organization_id",organization)
      .is("archived_at",null).neq("status","disqualified").lte("next_contact",today).order("next_contact").order("id").limit(20),
    client.from("crm_opportunities").select("id",{count:"exact",head:true}).eq("organization_id",organization)
      .eq("outcome","open").is("archived_at",null).lte("next_contact",today),
    client.from("commercial_documents").select("id",{count:"exact",head:true}).eq("organization_id",organization)
      .in("kind",["proposal","quote"]).gte("created_at",startOfDate(monday,timeZone))
      .lt("created_at",startOfDate(addCalendarDays(monday,7),timeZone)),
  ]);
  const validCount=(result:{count:number|null;error:unknown})=>result.error?null:result.count;
  const total=(left:number|null,right:number|null)=>left===null||right===null?null:left+right;
  const items:FollowUp[]|null=leadReturns.error?null:(leadReturns.data??[]).map(lead=>({
    id:lead.id,title:lead.name,contact:"Lead",next_contact:lead.next_contact,today,
    href:commercialUrl(organization,"leads",{id:lead.id}),
  }));
  return {
    leads:total(validCount(leads),validCount(requests)),
    returns:total(validCount(leadReturns),validCount(dealReturns)),
    proposals:validCount(proposals),
    items,
>>>>>>> 71727aca6a0933c66e0afa33964c0a2e57b3e398
  };
}
