import "server-only";
import { z } from "zod";
import { configuration, suggestion } from "@/features/crm/templates";
import { organizationAccess } from "@/server/modules/organizations/access";
import { ApiError, parse } from "@/server/core/api";

const columns = "id,name,configuration,revision,updated_at";
const update = z.strictObject({ configuration:configuration.strict(), revision:z.int().min(1).max(2147483647) });
const row = z.object({id:z.uuid(),name:z.string(),configuration,revision:z.int().positive(),updated_at:z.string()});
export const crmPage = z.coerce.number().int().min(1).max(500).default(1);
const pageSize = 20;

function checkDatabase(error: {code:string} | null) {
  if (!error) return;
  if (error.code === "23505") throw new ApiError("conflict");
  if (error.code === "42501") throw new ApiError("forbidden");
  if (error.code === "23514") throw new ApiError("invalid");
  throw new ApiError("unavailable");
}

export async function listCrm(organizationId:string, page = 1) {
  const {client,organizationId:id} = await organizationAccess(organizationId,"read");
  const offset = (page - 1) * pageSize;
  const {data,error} = await client.from("crm_configurations").select(columns)
    .eq("organization_id",id).order("created_at",{ascending:false}).order("id").range(offset,offset+pageSize);
  checkDatabase(error);
  const records = row.array().parse(data);
  return {models:records.slice(0,pageSize),hasMore:page<500&&records.length>pageSize};
}

export async function getCrm(organizationId:string, crmId:string) {
  const {client,organizationId:id} = await organizationAccess(organizationId,"read");
  const recordId = parse(z.uuid(),crmId);
  const {data,error} = await client.from("crm_configurations").select(columns)
    .eq("organization_id",id).eq("id",recordId).maybeSingle();
  checkDatabase(error);
  return data ? row.parse(data) : null;
}

export async function createCrm(organizationId:string, input:unknown) {
  const {client,organizationId:id} = await organizationAccess(organizationId,"write");
  const model = parse(configuration.strict(),input);
  const {data,error} = await client.from("crm_configurations").insert({
    organization_id:id, name:model.name, configuration:model,
  }).select(columns).single();
  checkDatabase(error);
  return row.parse(data);
}

export async function startBudgetModel(organizationId:string) {
  const {models}=await listCrm(organizationId);
  const preferred=models.find(model=>model.configuration.segment==="Serviços")??models[0];
  if(preferred) return preferred;
  const template={...suggestion("Acompanhar pedidos de orçamento de serviços"),name:"Meus orçamentos"};
  try {
    return await createCrm(organizationId,template);
  } catch(error) {
    if(error instanceof ApiError&&error.code==="conflict"){
      const {models}=await listCrm(organizationId);
      const existing=models.find(model=>model.name===template.name)??models[0];
      if(existing) return existing;
    }
    throw error;
  }
}

export async function updateCrm(organizationId:string, crmId:string, input:unknown) {
  const {client,organizationId:id} = await organizationAccess(organizationId,"write");
  const recordId = parse(z.uuid(),crmId);
  const {configuration:model,revision} = parse(update,input);
  const {data,error} = await client.from("crm_configurations").update({name:model.name,configuration:model})
    .eq("organization_id",id).eq("id",recordId).eq("revision",revision).select(columns).maybeSingle();
  checkDatabase(error);
  if (!data) throw new ApiError("conflict");
  return row.parse(data);
}

export async function deleteCrm(organizationId:string, crmId:string, input:unknown) {
  const {client,organizationId:id} = await organizationAccess(organizationId,"delete");
  const recordId = parse(z.uuid(),crmId);
  const {revision} = parse(update.pick({revision:true}),input);
  const {data,error} = await client.from("crm_configurations").delete()
    .eq("organization_id",id).eq("id",recordId).eq("revision",revision).select("id").maybeSingle();
  if (error?.code==="23514") throw new ApiError("conflict");
  checkDatabase(error);
  if (!data) throw new ApiError("conflict");
  return {id:recordId};
}
