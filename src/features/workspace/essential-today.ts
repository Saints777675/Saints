import "server-only";
import { organizationAccess } from "@/server/modules/organizations/access";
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
  };
}
