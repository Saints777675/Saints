import "server-only";
import { ApiError, parse } from "@/server/core/api";
import { studioCatalogCommand, type StudioBox, type StudioCatalog, type StudioService } from "@/features/workspace/catalog-contract";
import { organizationAccess } from "./access";

const tables = {
  services:"organization_service_catalog",
  boxes:"organization_schedulable_resources",
} as const;
const fields = {
  services:"id,name,duration_value,duration_unit,base_price_cents,is_package,package_items,price_hatch_cents,price_sedan_cents,price_suv_cents,price_picape_cents,active,revision",
  boxes:"id,name,description,display_order,active,revision",
} as const;
type Kind = keyof typeof tables;
type CatalogEntries = {services:StudioService;boxes:StudioBox};
type Membership = Awaited<ReturnType<typeof organizationAccess>>;
const pageSize = 25;
const optionLimit = 100;

async function catalogAccess(org:string, settings:boolean) {
  const access = await organizationAccess(org,settings?"settings":"read",true);
  if (access.segment!=="estetica_automotiva") throw new ApiError("forbidden");
  return access;
}

async function selectEntries<K extends Kind>({client,organizationId}:Membership,kind:K,activeOnly:boolean,offset:number,limit:number) {
  let query = client.from(tables[kind]).select(fields[kind]).eq("organization_id",organizationId);
  if (activeOnly) query=query.eq("active",true);
  else query=query.order("active",{ascending:false});
  if (kind==="boxes") query=query.order("display_order");
  const {data,error} = await query.order("name").order("id").range(offset,offset+limit-1)
    .overrideTypes<CatalogEntries[K][],{merge:false}>();
  if (error) throw new ApiError("unavailable");
  return data ?? [];
}

export async function readCatalogSettings(org:string,servicesPage=1,boxesPage=1):Promise<StudioCatalog> {
  const access = await catalogAccess(org,true);
  const [services,boxes] = await Promise.all([
    selectEntries(access,"services",false,(servicesPage-1)*pageSize,pageSize+1),
    selectEntries(access,"boxes",false,(boxesPage-1)*pageSize,pageSize+1),
  ]);
  return {
    services:services.slice(0,pageSize),moreServices:services.length>pageSize,
    boxes:boxes.slice(0,pageSize),moreBoxes:boxes.length>pageSize,
  };
}

export async function readActiveCatalog<K extends Kind>(org:string,kind:K):Promise<CatalogEntries[K][]> {
  const access = await catalogAccess(org,false);
  const entries: CatalogEntries[K][] = [];
  for (let offset=0;;offset+=optionLimit) {
    const batch = await selectEntries(access,kind,true,offset,optionLimit);
    entries.push(...batch);
    if (batch.length<optionLimit) return entries;
  }
}

export async function writeCatalogSettings(org:string,input:unknown) {
  const {client,organizationId} = await catalogAccess(org,true);
  const command = parse(studioCatalogCommand,input);
  const kind = command.action==="set_active"?command.kind:command.action==="save_service"?"services":"boxes";
  const values = command.action==="set_active"
    ? {active:command.active}
    : command.action==="save_service"
      ? {
          name:command.value.name,
          duration_value:command.value.duration_value,
          duration_unit:command.value.duration_unit,
          base_price_cents:command.value.base_price_cents,
          ...(command.value.is_package!==undefined ? {is_package:command.value.is_package} : {}),
          ...(command.value.package_items!==undefined ? {package_items:command.value.package_items} : {}),
          ...(command.value.price_hatch_cents!==undefined ? {price_hatch_cents:command.value.price_hatch_cents} : {}),
          ...(command.value.price_sedan_cents!==undefined ? {price_sedan_cents:command.value.price_sedan_cents} : {}),
          ...(command.value.price_suv_cents!==undefined ? {price_suv_cents:command.value.price_suv_cents} : {}),
          ...(command.value.price_picape_cents!==undefined ? {price_picape_cents:command.value.price_picape_cents} : {}),
        }
      : command.value;
  const target = command.target;
  const table = client.from(tables[kind]);
  const result = target
    ? await table.update({...values,revision:target.revision+1}).eq("organization_id",organizationId)
      .eq("id",target.id).eq("revision",target.revision).select("id").maybeSingle()
    : await table.insert({...values,organization_id:organizationId}).select("id").single();
  if (result.error?.code==="23505") throw new ApiError("duplicate_catalog_name");
  if (result.error?.code==="42501") throw new ApiError("forbidden");
  if (result.error?.code==="23514") throw new ApiError("invalid");
  if (result.error) throw new ApiError("unavailable");
  if (!result.data) throw new ApiError("conflict");
  return {id:result.data.id};
}
