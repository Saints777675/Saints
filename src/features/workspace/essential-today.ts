import "server-only";
import { organizationAccess } from "@/server/modules/organizations/access";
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
  };
}
