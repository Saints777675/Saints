import "server-only";
import { cookies } from "next/headers";
import { z } from "zod";
import { ApiError, parse } from "@/server/core/api";
import { minuteLimit } from "@/server/core/rate-limit";
import {
  automotiveSearchKinds,
  commandModules,
  defaultPreferences,
  legacySearchKinds,
  searchKinds,
  workspacePath,
} from "@/features/workspace/command-catalog";
import {
  searchAutomotiveRecords,
  type AutomotiveContactRecord,
  type AutomotiveQuoteRecord,
  type AutomotiveVehicleRecord,
} from "@/features/workspace/studio-search";
import { listOrganizations, organizationAccess } from "./access";
import { workspaceDate } from "@/features/crm/follow-ups";

const activeCookie = "saints-active-workspace";
const searchLimit = minuteLimit(45);
const modules = z.array(z.enum(commandModules)).max(commandModules.length).transform(values=>[...new Set(values)]);
const preferencesSchema = z.object({favorites:modules,recent:modules,hidden:modules,collapsed:z.boolean(),muteCommercial:z.boolean(),searchKind:z.enum(legacySearchKinds).default("all")}).strict();
const preferenceRow = z.object({preferences:preferencesSchema,revision:z.int().positive()});
const storedPreferenceRow = z.object({preferences:z.unknown(),revision:z.int().positive()});
const searchInput = z.object({term:z.string().trim().min(2).max(80),kind:z.enum(searchKinds),page:z.int().min(0).max(40)}).strict();
const searchRow = z.object({kind:z.enum(["budget","contact","model","offer","lead","customer","document","vehicle","quote"]),resource_id:z.uuid(),model_id:z.uuid().nullable(),title:z.string()});
const contactSearchRow = z.object({id:z.uuid(),name:z.string(),phone:z.string().nullable().optional()});
const vehicleSearchRow = z.object({
  id:z.uuid(),
  contact_id:z.uuid(),
  identifier:z.string(),
  brand:z.string(),
  model:z.string(),
  color:z.string().nullable().optional(),
  year:z.number().int().nullable().optional(),
});
const quoteSearchRow = z.object({
  id:z.uuid(),
  title:z.string(),
  contact_id:z.uuid(),
  client_name:z.string().nullable().optional(),
  quote_details:z.object({
    vehicle:z.object({
      brand:z.string().optional(),
      model:z.string().optional(),
      plate:z.string().optional(),
    }).nullable().optional(),
  }).nullable().optional(),
});
const notificationRow = z.object({event_id:z.uuid(),created_at:z.string(),read_at:z.string().nullable(),crm_follow_up_events:z.object({crm_id:z.uuid(),opportunity_id:z.uuid(),kind:z.enum(["complete","reschedule","won","lost","reopen"])})});
const choiceSchema = z.discriminatedUnion("action",[
  z.object({action:z.literal("activate")}).strict(),
  z.object({action:z.literal("preferences"),revision:z.int().min(0).max(2147483646),preferences:preferencesSchema}).strict(),
  z.object({action:z.literal("read"),id:z.uuid().optional()}).strict(),
]);

export async function currentWorkspace(organization?:string, known?: Awaited<ReturnType<typeof listOrganizations>>) {
  const list = (known ?? await listOrganizations(true)).filter(workspace=>workspace.segment==="estetica_automotiva");
  if (organization !== undefined) {
    const match = list.find(item => item.id === organization);
    if (!match) throw new ApiError("not_found");
    return match;
  }
  const selected = (await cookies()).get(activeCookie)?.value;
  return list.find(item => item.id === selected) ?? list.find(item=>item.role==="owner") ?? list[0];
}

export async function activateWorkspaceCookie(org:string) {
  (await cookies()).set(activeCookie,org,{path:"/app",httpOnly:true,sameSite:"lax",secure:process.env.SITE_URL?.startsWith("https://"),maxAge:60*60*24*90});
}

export async function postLoginWorkspace() {
  const studios = (await listOrganizations().catch(()=>[])).filter(workspace=>workspace.segment);
  if (studios.length !== 1) return "/app";
  await activateWorkspaceCookie(studios[0].id);
  return workspacePath("/app",studios[0].id);
}

async function searchAutomotiveWorkspace(
  client: Awaited<ReturnType<typeof organizationAccess>>["client"],
  organizationId: string,
  input: { term: string; kind: z.infer<typeof searchInput>["kind"]; page: number },
) {
  const automotiveKind = parse(z.enum(automotiveSearchKinds), input.kind);
  const needContacts = automotiveKind === "all" || automotiveKind === "customer" || automotiveKind === "vehicle";
  const needVehicles = automotiveKind === "all" || automotiveKind === "vehicle";
  const needQuotes = automotiveKind === "all" || automotiveKind === "quote";

  const [contactsResult, vehiclesResult, quotesResult] = await Promise.all([
    needContacts
      ? client
          .from("commercial_contacts")
          .select("id,name,phone")
          .eq("organization_id", organizationId)
          .is("archived_at", null)
          .order("name")
          .order("id")
          .limit(500)
      : Promise.resolve({ data: [], error: null }),
    needVehicles
      ? client
          .from("customer_assets")
          .select("id,contact_id,identifier,brand,model,color,year")
          .eq("organization_id", organizationId)
          .order("identifier")
          .order("id")
          .limit(500)
      : Promise.resolve({ data: [], error: null }),
    needQuotes
      ? client
          .from("studio_quote_listing")
          .select("id,title,contact_id,client_name,quote_details")
          .eq("organization_id", organizationId)
          .order("created_at", { ascending: false })
          .order("id")
          .limit(500)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (contactsResult.error || vehiclesResult.error || quotesResult.error) {
    throw new ApiError("unavailable");
  }

  const contacts: AutomotiveContactRecord[] = contactSearchRow.array().parse(contactsResult.data ?? []);
  const vehicles: AutomotiveVehicleRecord[] = vehicleSearchRow.array().parse(vehiclesResult.data ?? []);
  const quotes: AutomotiveQuoteRecord[] = quoteSearchRow.array().parse(quotesResult.data ?? []).map(row => ({
    id: row.id,
    title: row.title,
    contact_id: row.contact_id,
    client_name: row.client_name ?? null,
    vehicle: row.quote_details?.vehicle ?? null,
  }));

  return searchAutomotiveRecords({
    term: input.term,
    kind: automotiveKind,
    page: input.page,
    contacts,
    vehicles,
    quotes,
  });
}

export async function searchWorkspace(org:string, input:unknown) {
  const {client,organizationId,userId,segment} = await organizationAccess(org,"read",true);
  const {term,kind,page} = parse(searchInput,input);
  searchLimit(userId);
  if (segment === "estetica_automotiva") {
    return searchAutomotiveWorkspace(client, organizationId, { term, kind, page });
  }
  const legacyKind = parse(z.enum(legacySearchKinds), kind);
  const {data,error} = await client.rpc("workspace_search",{org:organizationId,term,search_kind:legacyKind,page_offset:page*12});
  if (error) throw new ApiError("unavailable");
  const records = searchRow.array().parse(data);
  return {items:records.slice(0,12),hasMore:records.length>12 && page<40};
}

export async function workspaceExperience(org:string, query:URLSearchParams) {
  const {client,userId} = await organizationAccess(org,"read");
  if (query.has("notifications")) {
    const page = parse(z.coerce.number().int().min(0).max(40),query.get("page")??"0");
    const index = page*15;
    const unread = query.get("notifications") === "unread";
    let select = client.from("workspace_notifications").select("event_id,created_at,read_at,crm_follow_up_events!inner(crm_id,opportunity_id,kind)")
      .eq("organization_id",org).eq("user_id",userId).order("created_at",{ascending:false}).order("event_id",{ascending:false});
    if (unread) select = select.is("read_at",null);
    const {data,error} = await select.range(index,index+15);
    if (error) throw new ApiError("unavailable");
    const records = notificationRow.array().parse(data);
    if (page!==0) return {items:records.slice(0,15),hasMore:records.length>15 && page<40};
    const workspace=await client.from("organizations").select("time_zone").eq("id",org).maybeSingle();
    const reminders=workspace.error?null:await client.from("commercial_leads").select("id,name,next_contact")
      .eq("organization_id",org).eq("owner_id",userId).is("archived_at",null).neq("status","disqualified")
      .lte("next_contact",workspaceDate(workspace.data?.time_zone)).order("next_contact").order("id").limit(5);
    const due=z.array(z.object({id:z.uuid(),name:z.string().max(90),next_contact:z.iso.date()})).safeParse(reminders?.data);
    return {items:records.slice(0,15),hasMore:records.length>15 && page<40,reminders:due.success?due.data:[]};
  }
  const {data,error} = await client.from("workspace_preferences").select("preferences,revision").eq("organization_id",org).eq("user_id",userId).maybeSingle();
  if (error) throw new ApiError("unavailable");
  if (!data) return {preferences:defaultPreferences,revision:0};
  const previous = storedPreferenceRow.parse(data);
  return {preferences:preferencesSchema.safeParse(previous.preferences).data??defaultPreferences,revision:previous.revision};
}

export async function editWorkspaceExperience(org:string, input:unknown) {
  const {client,userId} = await organizationAccess(org,"read");
  const change = parse(choiceSchema,input);
  if (change.action === "activate") {
    await activateWorkspaceCookie(org);
    return {id:org};
  }
  if (change.action === "read") {
    let query = client.from("workspace_notifications").update({read_at:new Date().toISOString()})
      .eq("organization_id",org).eq("user_id",userId).is("read_at",null);
    if (change.id) query = query.eq("event_id",change.id);
    const {error} = await query;
    if (error) throw new ApiError("unavailable");
    return {};
  }
  const {preferences,revision} = change;
  const table = client.from("workspace_preferences");
  const write = revision === 0 ? table.insert({organization_id:org,preferences}) : table.update({preferences,revision:revision+1})
    .eq("organization_id",org).eq("user_id",userId).eq("revision",revision);
  const {data,error} = await write.select("preferences,revision").maybeSingle();
  if (error?.code === "23505" || (!data && !error)) throw new ApiError("conflict");
  if (error) throw new ApiError("unavailable");
  return preferenceRow.parse(data);
}
