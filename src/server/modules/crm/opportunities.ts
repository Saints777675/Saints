import "server-only";
import { z } from "zod";
import { ApiError, parse } from "@/server/core/api";
import { listOrganizations, organizationAccess } from "@/server/modules/organizations/access";
import { addCalendarDays, workspaceDate } from "@/features/crm/follow-ups";

const fields = z.object({
  title:z.string().trim().min(1).max(90), contact:z.string().trim().min(1).max(90),
  stage:z.string().trim().min(1).max(40), next_contact:z.iso.date().nullable(),
});
const row = fields.extend({id:z.uuid(),organization_id:z.uuid(),crm_id:z.uuid(),revision:z.int().positive(),outcome:z.enum(["open","won","lost"])});
const columns = "id,organization_id,crm_id,title,contact,stage,next_contact,revision,outcome";
export type Opportunity = z.infer<typeof row>;

export async function listOpportunities(organizationId:string, crmId?:string, selected?:string) {
  const {client} = await organizationAccess(organizationId,"read");
  const scoped=()=>{
    const query=client.from("crm_opportunities").select(columns).eq("organization_id",organizationId);
    return crmId?query.eq("crm_id",crmId):query;
  };
  const {data,error} = await scoped().order("updated_at",{ascending:false}).order("id").limit(100);
  if(error) throw new ApiError("unavailable");
  const items=row.array().parse(data);
  if(!selected || items.some(item=>item.id===selected)) return items;
  const target=await scoped().eq("id",selected).maybeSingle();
  if(target.error) throw new ApiError("unavailable");
  return target.data?[row.parse(target.data),...items]:items;
}

export async function listBudgetProposals(organizationId:string,opportunityId:string) {
  const {client}=await organizationAccess(organizationId,"read");
  const {data,error}=await client.from("commercial_documents").select("id,title")
    .eq("organization_id",organizationId).eq("opportunity_id",opportunityId).in("kind",["proposal","quote"])
    .order("created_at",{ascending:false}).limit(40);
  if (error) throw new ApiError("unavailable");
  return data;
}

export async function saveOpportunity(organizationId:string, crmId:string, input:unknown, version?:{id:string;revision:number}, request?:string) {
  const {client} = await organizationAccess(organizationId,"write");
  const crm = parse(z.uuid(),crmId);
  const values = parse(fields.strict(),input);
  const table = client.from("crm_opportunities");
  const creation = request ? parse(z.uuid(),request) : undefined;
  const result = version
    ? await table.update(values).eq("organization_id",organizationId).eq("crm_id",crm)
      .eq("id",parse(z.uuid(),version.id)).eq("revision",parse(z.int().positive().max(2147483647),version.revision)).select(columns).maybeSingle()
    : await table.insert({...values,organization_id:organizationId,crm_id:crm,...(creation ? {creation_request:creation} : {})}).select(columns).single();
  if (!version && creation && result.error?.code==="23505") {
    const {data,error} = await client.from("crm_opportunities").select(columns).eq("organization_id",organizationId).eq("crm_id",crm).eq("creation_request",creation).maybeSingle();
    if (error) throw new ApiError("unavailable");
    const previous = data ? row.parse(data) : null;
    if (!previous || previous.title!==values.title || previous.contact!==values.contact || previous.stage!==values.stage || previous.next_contact!==values.next_contact) throw new ApiError("conflict");
    return previous;
  }
  if(result.error?.code==="23514" || result.error?.code==="22008") throw new ApiError("invalid");
  if(result.error?.code==="23503") throw new ApiError("not_found");
  if(result.error?.code==="42501") throw new ApiError("forbidden");
  if(result.error) throw new ApiError("unavailable");
  if(!result.data) throw new ApiError("conflict");
  return row.parse(result.data);
}

export async function listFollowUps(organization?:string) {
  const access = await listOrganizations();
  const organizations = organization ? access.filter(item=>item.id===organization) : access;
  const results = await Promise.all(organizations.map(async org => {
    const {client} = await organizationAccess(org.id,"read");
    const today = workspaceDate(org.timeZone);
    function groupsFor(includeArchiveFilter:boolean) {
      const scoped=()=>{
        const query=client.from("crm_opportunities").select(columns).eq("organization_id",org.id).eq("outcome","open");
        return includeArchiveFilter?query.is("archived_at",null):query;
      };
      const queries=[scoped().lt("next_contact",today),scoped().eq("next_contact",today),
        scoped().gt("next_contact",today).lte("next_contact",addCalendarDays(today,7)),scoped().is("next_contact",null)];
      return Promise.all(queries.map(query=>query.order("next_contact").order("id").limit(20)));
    }
    const current=await groupsFor(true);
    const groups=current.some(group=>group.error?.code==="42703"||group.error?.code==="PGRST204")?await groupsFor(false):current;
    const items = groups.flatMap(group => {
      if(group.error) throw new ApiError("unavailable");
      return row.array().parse(group.data).map(item => ({...item,today,workspace:org.name,writable:org.role!=="viewer"}));
    });
    if (items.length) return {items, hasBudgets:true};
    const existing = await client.from("crm_opportunities").select("id").eq("organization_id",org.id).limit(1);
    if (existing.error) throw new ApiError("unavailable");
    return {items, hasBudgets:Boolean(existing.data?.length)};
  }));
  return {
    items:results.flatMap(result=>result.items),
    hasBudgets:results.some(result=>result.hasBudgets),
    canCreate:organizations.some(org=>org.role!=="viewer"),
  };
}
