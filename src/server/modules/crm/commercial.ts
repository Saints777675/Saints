import "server-only";
import { createHash } from "node:crypto";
import { commercialCommand, commercialQuery, dealAmountTotals, defaultWeights, type CommercialQuery } from "@/features/commercial/contracts";
import { serializeCommercialCsv } from "@/features/commercial/csv";
import { workspaceDate } from "@/features/crm/follow-ups";
import { organizationAccess } from "@/server/modules/organizations/access";
import { ApiError, parse } from "@/server/core/api";
import { minuteLimit } from "@/server/core/rate-limit";
import { createCrm, updateCrm } from "./service";
import { openOffer } from "./workflow";
import { readActiveCatalog } from "@/server/modules/organizations/catalog";
import { quoteToken } from "@/features/commercial/studio-quote-contract";
import { maximumDealCents } from "@/features/commercial/deal-money";
import { siteOrigin } from "@/config/site";

const pageSize = 25;
const limitRead = minuteLimit(120);
const limitWrite = minuteLimit(35);
const limitExport = minuteLimit(8);
const tableByResource = {lead:"commercial_leads",deal:"crm_opportunities",contact:"commercial_contacts"} as const;
const tables = {leads:"commercial_leads",opportunities:"crm_opportunities",contacts:"commercial_contacts",activities:"commercial_activities",documents:"commercial_documents",proposals:"commercial_documents","follow-ups":"commercial_leads"} as const;
const leadFields = "id,name,email,company,phone,source,segment,location,list_name,website,linkedin,presence,evidence_source,consulted_on,tags,status,owner_id,next_contact,next_action,notes,score_inputs,favorite,archived_at,revision,created_at,updated_at";
const dealFields = "id,crm_id,title,contact,contact_id,lead_id,stage,outcome,revision,updated_at,next_contact,next_action,amount_cents,owner_id,expected_close,loss_reason,notes,archived_at,favorite,tags,custom_fields";
const contactFields = "id,name,email,phone,company_id,customer_at,archived_at,favorite,notes";
const docFields = "id,kind,title,current_version,approved_version,opportunity_id,contact_id,created_at";
const contactOptionFields = "id,name,company_id,customer_at";
const companyOptionFields = "id,name,website";
const dealOptionFields = "id,title,contact_id";
const activityFields = "id,kind,detail,created_at,actor_id,lead_id,contact_id,opportunity_id";
const fields = {leads:leadFields,opportunities:dealFields,contacts:contactFields,activities:activityFields,documents:docFields,proposals:docFields,"follow-ups":leadFields};
type DataClient = Awaited<ReturnType<typeof organizationAccess>>["client"];
type Query = CommercialQuery;

function verified<T>({data,error}:{data:T;error:{code:string}|null}) {
  if (!error) return data;
  if (error.code === "42501") throw new ApiError("forbidden");
  if (error.code === "P0422") throw new ApiError("quote_missing_whatsapp");
  if (error.code === "P0002" || error.code === "23503") throw new ApiError("not_found");
  if (["23505","40001","40P01"].includes(error.code)) throw new ApiError("conflict");
  if (["23514","22008","22P02","23502"].includes(error.code)) throw new ApiError("invalid");
  throw new ApiError("unavailable");
}

function searchTerm(value?:string) {
  return value?.replace(/[\\%_*]/g,"") || null;
}

function commercialRows(client: DataClient, org: string, options: Query, count?:"exact", withConfirmation = false) {
  const {view,id,funnel,stage,status,q,owner,segment,list,tag,sort,archive,favorite,customer,company} = options;
  const selectedFields = withConfirmation ? fields[view] + ",amount_confirmed_cents" : fields[view];
  const query = client.from(tables[view]).select(selectedFields,{count}).eq("organization_id",org);
  if (id) return query.eq("id",id).limit(1);
  const lead = view === "leads" || view === "follow-ups";
  const deal = view === "opportunities";
  const contact = view === "contacts";
  if (lead || deal || contact) {
    if (archive) query.not("archived_at","is",null);
    else query.is("archived_at",null);
    if (favorite) query.eq("favorite",true);
  }
  if (view === "proposals") query.in("kind",["proposal","quote"]);
  if (view === "follow-ups") query.is("archived_at",null).neq("status","disqualified");
  if (deal) {
    if (funnel) query.eq("crm_id",funnel);
    if (stage) query.eq("stage",stage);
    if (status) query.eq("outcome",status);
  }
  if (lead) {
    if (status) query.eq("status",status);
    if (segment) query.eq("segment",segment);
    if (list) query.eq("list_name",list);
  }
  if (owner && (lead || deal)) query.eq("owner_id",owner);
  if (tag && (lead || deal)) query.contains("tags",[tag]);
  if (customer && contact) query.not("customer_at","is",null);
  if (company && contact) query.eq("company_id",company);
  const title = lead || contact ? "name" : "title";
  const safe = searchTerm(q);
  if (safe && view !== "activities") query.ilike(title,`%${safe}%`);
  const order = view === "follow-ups" ? "next_contact" : sort === "name" && view !== "activities" ? title : deal && sort === "value" ? "amount_cents" : deal && sort === "close" ? "expected_close" : deal ? "updated_at" : contact ? "name" : "created_at";
  return query.order(order,{ascending:["name","title","expected_close","next_contact"].includes(order),nullsFirst:false}).order("id");
}

function vehicleContacts(client:DataClient,org:string,options:Query,offset:number,limit:number) {
  return client.rpc("search_vehicle_contacts",{
    org,term:options.q,include_archived:Boolean(options.archive),only_favorites:Boolean(options.favorite),
    only_customers:Boolean(options.customer),company:options.company??null,page_offset:offset,row_limit:limit,
  });
}

export async function commercialListing(org: string, raw: unknown, linked: {deal?:string;contact?:string;offer?:boolean} = {}) {
  const options = parse(commercialQuery,raw);
  const catalogView = ["opportunities","proposals","documents"].includes(options.view) && !options.id;
  const {client,userId,segment} = await organizationAccess(org,"read",options.view==="contacts"||catalogView);
  limitRead(userId);
  const offset = (options.page-1)*pageSize;
  const view = options.view;
  const studioContacts = view==="contacts" && segment==="estetica_automotiva";
  const selection = commercialRows(client,org,options);
  const studioSearch = studioContacts && !options.id && options.q
    ? vehicleContacts(client,org,options,offset,pageSize+1) : null;
  const countDealAmounts = view === "opportunities" && !options.id;
  const dealsWithConfirmation = async () => {
    const response = await commercialRows(client,org,options,undefined,true).range(offset,offset+pageSize);
    return ["42703","PGRST204"].includes(response.error?.code??"") ? selection.range(offset,offset+pageSize) : response;
  };
  const documents = view === "documents" || view === "proposals";
  const services = segment && catalogView ? readActiveCatalog(org,"services").catch(()=>undefined) : undefined;
  const requestedDeal = documents ? parse(commercialQuery.shape.id,linked.deal)?.toLowerCase() : undefined;
  const requestedContact = documents ? parse(commercialQuery.shape.id,linked.contact)?.toLowerCase() : undefined;
  const timeZone = view==="follow-ups" ? verified(await client.from("organizations").select("time_zone").eq("id",org).single())?.time_zone : undefined;
  const today = view==="follow-ups" ? workspaceDate(timeZone) : undefined;
  const returns = today ? Promise.all([
    commercialRows(client,org,options).lt("next_contact",today).range(offset,offset+pageSize),
    commercialRows(client,org,options).eq("next_contact",today).range(offset,offset+pageSize),
    commercialRows(client,org,options).gt("next_contact",today).range(offset,offset+pageSize),
    commercialRows(client,org,options).is("next_contact",null).range(offset,offset+pageSize),
  ]) : null;
  const [items, pipelines, members, contacts, companies, saved, templates, weights, deals, variants, amounts] = await Promise.all([
    returns ?? studioSearch ?? (countDealAmounts ? dealsWithConfirmation() : options.id ? selection : selection.range(offset,offset+pageSize)),
    ["leads","opportunities"].includes(view) ? client.from("crm_configurations").select("id,name,configuration,revision").eq("organization_id",org).order("name").limit(100) : null,
    !documents ? client.rpc("commercial_members",{org}) : null,
    view === "opportunities" || documents ? client.from("commercial_contacts").select(contactOptionFields).eq("organization_id",org).is("archived_at",null).order("name").limit(100) : null,
    view === "contacts" && !studioContacts ? client.from("commercial_companies").select(companyOptionFields).eq("organization_id",org).order("name").limit(100) : null,
    view === "opportunities" ? client.from("commercial_views").select("id,name,settings").eq("organization_id",org).order("name").limit(100) : null,
    documents ? client.from("commercial_document_templates").select("id,name,kind,scope,items,terms").eq("organization_id",org).order("name").limit(100) : null,
    view === "leads" ? client.from("commercial_score_settings").select("fit,need,information,relationship,interest").eq("organization_id",org).maybeSingle() : null,
    documents ? client.from("crm_opportunities").select(dealOptionFields).eq("organization_id",org).is("archived_at",null).order("updated_at",{ascending:false}).limit(100) : null,
    documents && options.id ? client.from("commercial_document_versions").select("version,snapshot,created_at,actor_id").eq("organization_id",org).eq("document_id",options.id).order("version",{ascending:false}).limit(100) : null,
    countDealAmounts ? client.rpc("commercial_deal_totals",{
      org,funnel:options.funnel??null,selected_stage:options.stage??null,status:options.status??null,owner:options.owner??null,
      tag:options.tag??null,favorites:Boolean(options.favorite),archived:Boolean(options.archive),search_term:searchTerm(options.q),
    }) : null,
  ]);
  const groups = Array.isArray(items) ? items.map(result=>verified(result)??[]) : null;
  const list = groups ? groups.flatMap(group=>group.slice(0,pageSize)) : Array.isArray(items) ? [] : verified(items) ?? [];
  if (options.id && !list.length) throw new ApiError("not_found");
  const assetResult = studioContacts && options.id
    ? await (async () => {
        const full = await client.from("customer_assets")
          .select("id,identifier,brand,model,color,year,notes,last_service_name,last_service_at,next_maintenance_on")
          .eq("organization_id",org).eq("contact_id",options.id).eq("kind","vehicle").order("identifier").order("id")
          .range(offset,offset+pageSize);
        return ["42703","PGRST204"].includes(full.error?.code??"")
          ? client.from("customer_assets").select("id,identifier,brand,model,color,year,notes")
              .eq("organization_id",org).eq("contact_id",options.id).eq("kind","vehicle").order("identifier").order("id")
              .range(offset,offset+pageSize)
          : full;
      })()
    : null;
  const assetRows = assetResult && !["42P01","PGRST205"].includes(assetResult.error?.code??"")
    ? verified(assetResult) ?? [] : undefined;
  const current = options.id ? list[0] as unknown as {company_id?:string|null;contact_id?:string|null;opportunity_id?:string|null} : undefined;
  if (documents && current && ((requestedDeal && requestedDeal!==current.opportunity_id) || (requestedContact && requestedContact!==current.contact_id))) throw new ApiError("not_found");
  const dealOptions = deals ? verified(deals) ?? [] : [];
  const contactOptions = contacts ? verified(contacts) ?? [] : [];
  const companyOptions = companies ? verified(companies) ?? [] : [];
  const selectionId = requestedDeal ?? (documents ? current?.opportunity_id : undefined);
  const selectedDealQuery = selectionId ? client.from("crm_opportunities").select(`${dealOptionFields},crm_id`).eq("organization_id",org).eq("id",selectionId) : undefined;
  const selectedDeal = selectedDealQuery ? verified(await (requestedDeal ? selectedDealQuery.is("archived_at",null) : selectedDealQuery).maybeSingle()) : null;
  if (requestedDeal && (!selectedDeal || (requestedContact && selectedDeal.contact_id!==requestedContact))) throw new ApiError("not_found");
  if (selectedDeal && !dealOptions.some(item=>item.id===selectedDeal.id)) {
    const {id,title,contact_id}=selectedDeal;
    dealOptions.unshift({id,title,contact_id});
  }
  const contactIds = new Set([requestedContact,selectedDeal?.contact_id,current?.contact_id].filter((id): id is string=>Boolean(id)));
  const missingContacts = [...contactIds].filter(id=>!contactOptions.some(item=>item.id===id));
  if (missingContacts.length) {
    const response = await client.from("commercial_contacts").select(`${contactOptionFields},archived_at`).eq("organization_id",org).in("id",missingContacts);
    const exact = (verified(response) ?? []).filter(item=>item.id!==requestedContact||item.archived_at===null);
    contactOptions.unshift(...exact.map(({id,name,company_id,customer_at})=>({id,name,company_id,customer_at})));
  }
  if (requestedContact && !contactOptions.some(item=>item.id===requestedContact)) throw new ApiError("not_found");
  let entries: unknown[] = [];
  let relatedDeals: unknown[] = [];
  let relatedDocuments: unknown[] = [];
  let relatedContacts: unknown[] = [];
  let offer: unknown;
  if (options.id && (view === "leads" || view === "opportunities" || view === "contacts")) {
    const key = view === "leads" ? "lead_id" : view === "contacts" ? "contact_id" : "opportunity_id";
    const [activity, negotiations, docs, previous] = await Promise.all([
      client.from("commercial_activities").select(activityFields).eq("organization_id",org).eq(key,options.id).order("created_at",{ascending:false}).limit(40),
      view !== "opportunities" && !studioContacts ? client.from("crm_opportunities").select(dealFields).eq("organization_id",org).eq(key,options.id).order("updated_at",{ascending:false}).limit(40) : null,
      studioContacts ? client.from("studio_quote_listing").select("id,title").eq("organization_id",org).eq("contact_id",options.id).order("created_at",{ascending:false}).limit(40)
        : view !== "leads" ? client.from("commercial_documents").select(docFields).eq("organization_id",org).eq(key,options.id).order("created_at",{ascending:false}).limit(40) : null,
      view === "opportunities" ? client.from("crm_follow_up_events").select("id,kind,note,occurred_at,actor_id,opportunity_id,next_contact").eq("organization_id",org).eq("opportunity_id",options.id).order("occurred_at",{ascending:false}).limit(40) : null,
    ]);
    entries = [...(verified(activity) ?? []),...(previous ? verified(previous) ?? [] : []).map(event=>({
      id:event.id,kind:event.kind,actor_id:event.actor_id,created_at:event.occurred_at,opportunity_id:event.opportunity_id,lead_id:null,contact_id:null,
      detail:[event.note,event.next_contact].filter(Boolean).join(" · "),
    }))].sort((a,b)=>b.created_at.localeCompare(a.created_at)).slice(0,40);
    relatedDeals = negotiations ? verified(negotiations) ?? [] : [];
    relatedDocuments = docs ? verified(docs) ?? [] : [];
    if (view === "contacts" && !studioContacts && current?.company_id) {
      const companyId = current.company_id;
      const [people,company] = await Promise.all([
        client.from("commercial_contacts").select("id,name,email,phone").eq("organization_id",org).eq("company_id",companyId).is("archived_at",null).order("name").limit(50),
        companyOptions.some(item=>item.id===companyId) ? null : client.from("commercial_companies").select(companyOptionFields).eq("organization_id",org).eq("id",companyId).maybeSingle(),
      ]);
      relatedContacts = verified(people) ?? [];
      const selectedCompany = company ? verified(company) : null;
      if (selectedCompany) companyOptions.unshift(selectedCompany);
    }
  }
  if (selectedDeal && requestedDeal && linked.offer) {
    offer = (await openOffer({org,model:selectedDeal.crm_id,opportunity:requestedDeal})).offer;
  }
  const versions = variants ? verified(variants) ?? [] : [];
  const rows = variants ? list.map((item:unknown)=>({...item as Record<string,unknown>,commercial_document_versions:versions})) : groups ? list : list.slice(0,pageSize);
  return {
    rows, more:!options.id && (groups?groups.some(group=>group.length>pageSize):list.length>pageSize) && options.page<500,
    pipelines:pipelines ? verified(pipelines) ?? [] : [], members:members ? verified(members) ?? [] : [], contacts:contactOptions,
    companies:companyOptions, views:saved ? verified(saved) ?? [] : [], templates:templates ? verified(templates) ?? [] : [],
    weights:weights ? verified(weights) ?? defaultWeights : defaultWeights, deals:dealOptions, entries, relatedDeals, relatedDocuments, relatedContacts, offer,
    today, services:await services, vehicles:assetRows?.slice(0,pageSize), moreVehicles:Boolean(assetRows && assetRows.length>pageSize && options.page<500),
    dealTotals: amounts && !amounts.error && amounts.data!==null ? dealAmountTotals.parse(amounts.data) : null,
  };
}

export async function commercialExport(org:string,raw:unknown) {
  const query = parse(commercialQuery,raw);
  if (query.view !== "leads" && query.view !== "opportunities" && query.view !== "contacts") throw new ApiError("invalid");
  const {client,userId,segment} = await organizationAccess(org,"write",query.view==="contacts");
  limitExport(userId);
  const studioSearch = query.view==="contacts" && segment==="estetica_automotiva" && Boolean(query.q) && !query.id;
  const result = await (studioSearch ? vehicleContacts(client,org,query,0,1001) : commercialRows(client,org,query,"exact").limit(1000));
  const data:unknown[] = verified(result) ?? [];
  if (!studioSearch && result.count===null) throw new ApiError("unavailable");
  if ((studioSearch ? data.length : result.count??0)>1000) throw new ApiError("too_large");
  const headers = query.view === "leads" ? ["name","email","company","phone","source","segment","location","website","linkedin","tags","status","next_contact"] : query.view === "contacts" ? ["name","email","phone","customer_at"] : ["title","contact","stage","outcome","amount_cents","expected_close","next_contact"];
  return serializeCommercialCsv(headers,(data??[]).map(row=>{
    const values = row as unknown as Record<string,string|number|boolean|null|string[]>;
    return headers.map(key=>{const value=values[key];return Array.isArray(value)?value.join(" | "):typeof value==="boolean"?String(value):value??"";});
  }));
}

export async function executeCommercial(org:string,raw:unknown) {
  const command = parse(commercialCommand,raw);
  const quoteAction = command.action==="save_studio_quote"||command.action==="share_studio_quote";
  const {client,userId,segment} = await organizationAccess(org,"write",command.action==="link_vehicle"||command.action==="update_vehicle"||quoteAction);
  if (quoteAction&&!segment) throw new ApiError("forbidden");
  limitWrite(userId);
  async function rpc(name:string,args:Record<string,unknown>) {return verified(await client.rpc(name,{org,...args}));}
  async function revised(table:string,id:string,revision:number|undefined,values:Record<string,unknown>) {
    if (!revision) throw new ApiError("invalid");
    const result = verified(await client.from(table).update(values).eq("organization_id",org).eq("id",id).eq("revision",revision).select("id").maybeSingle());
    if (!result) throw new ApiError("conflict");
    return result;
  }
  switch(command.action) {
    case "save_pipeline":
      return command.id ? updateCrm(org,command.id,{configuration:command.configuration,revision:command.revision}) : createCrm(org,command.configuration);
    case "save_lead": {
      if (command.id) return revised("commercial_leads",command.id,command.revision,command.lead);
      const fingerprint=createHash("sha256").update(JSON.stringify([userId,command.request,command.lead])).digest("hex");
      const saved = await client.from("commercial_leads").insert({...command.lead,organization_id:org,request_id:command.request,request_hash:fingerprint}).select("id").single();
      if (saved.error?.code === "23505") {
        const repeated = verified(await client.from("commercial_leads").select("id").eq("organization_id",org).eq("request_id",command.request).eq("request_hash",fingerprint).maybeSingle());
        if (repeated) return repeated;
      }
      return verified(saved);
    }
    case "import_leads": {
      const inserted = Number(await rpc("import_commercial_leads",{rows:command.rows}));
      return {inserted,skipped:command.rows.length-inserted};
    }
    case "convert_lead": return {id:await rpc("convert_commercial_lead",{lead:command.id,funnel:command.funnel,target_stage:command.stage})};
    case "create_contact": return {id:await rpc("create_commercial_contact",{person_name:command.contact.name,address:command.contact.email,telephone:command.contact.phone,business:command.contact.company,as_customer:command.contact.customer})};
    case "link_vehicle": {
      if (segment !== "estetica_automotiva") throw new ApiError("forbidden");
      const target = verified(await client.from("commercial_contacts").select("id")
        .eq("organization_id",org).eq("id",command.contact).is("archived_at",null).maybeSingle());
      if (!target) throw new ApiError("not_found");
      const result = await client.from("customer_assets").insert({
        ...command.vehicle,organization_id:org,contact_id:target.id,
      }).select("id").single();
      if (result.error?.code==="23505") throw new ApiError("duplicate_plate");
      return verified(result);
    }
    case "update_vehicle": {
      if (segment !== "estetica_automotiva") throw new ApiError("forbidden");
      const result = verified(await client.from("customer_assets").update(command.vehicle)
        .eq("organization_id",org).eq("id",command.id).select("id").maybeSingle());
      if (!result) throw new ApiError("not_found");
      return result;
    }
    case "update_contact": {
      const {action:_,id,...values}=command;
      void _;
      const result=verified(await client.from("commercial_contacts").update(values).eq("organization_id",org).eq("id",id).select("id").maybeSingle());
      if (!result) throw new ApiError("not_found");
      return result;
    }
    case "save_company": {
      const values={name:command.name,website:command.website};
      const table=client.from("commercial_companies");
      const result=verified(await (command.id?table.update(values).eq("organization_id",org).eq("id",command.id):table.insert({...values,organization_id:org})).select("id").maybeSingle());
      if (!result) throw new ApiError("not_found");
      return result;
    }
    case "save_weights": {
      const result=await client.from("commercial_score_settings").update(command.weights).eq("organization_id",org).select("organization_id").maybeSingle();
      return verified(result) ?? verified(await client.from("commercial_score_settings").insert({...command.weights,organization_id:org}).select("organization_id").single());
    }
    case "save_deal": {
      const target = verified(await client.from("commercial_contacts").select("name").eq("organization_id",org).eq("id",command.deal.contact_id).is("archived_at",null).maybeSingle());
      if (!target) throw new ApiError("not_found");
      const values = {...command.deal,contact:target.name};
      return command.id ? revised("crm_opportunities",command.id,command.revision,values) : verified(await client.from("crm_opportunities").insert({...values,organization_id:org,crm_id:command.funnel}).select("id").single());
    }
    case "move_deal": return revised("crm_opportunities",command.id,command.revision,{stage:command.stage});
    case "set_deal_amount": return revised("crm_opportunities",command.id,command.revision,{
      amount_cents:command.amount_cents,amount_confirmed_cents:command.confirm ? command.amount_cents : null,
    });
    case "follow_deal": {
      await rpc("follow_commercial_deal",{model:command.funnel,opportunity:command.id,request_id:command.request,expected_revision:command.revision,event_kind:command.kind,next_date:command.date,event_note:command.note});
      return {id:command.id};
    }
    case "activity": return {id:await rpc("record_commercial_activity",{resource_kind:command.resource,resource:command.id,action:command.kind,note:command.note})};
    case "set_flag": {
      const values = command.flag === "archive" ? {archived_at:command.enabled?new Date().toISOString():null} : {favorite:command.enabled};
      const table=tableByResource[command.resource];
      if (command.resource !== "contact") return revised(table,command.id,command.revision,values);
      const result = verified(await client.from(table).update(values).eq("organization_id",org).eq("id",command.id).select("id").maybeSingle());
      if (!result) throw new ApiError("not_found");
      return result;
    }
    case "bulk_deals": return {updated:await rpc("bulk_commercial_deals",{records:command.records,target_stage:command.stage??null,archived:command.archive??null})};
    case "save_view": {
      const previous=verified(await client.from("commercial_views").update({settings:command.settings}).eq("organization_id",org).eq("name",command.name).select("id").maybeSingle());
      return previous ?? verified(await client.from("commercial_views").insert({organization_id:org,name:command.name,settings:command.settings}).select("id").single());
    }
    case "delete_view": return verified(await client.from("commercial_views").delete().eq("organization_id",org).eq("id",command.id).select("id").maybeSingle());
    case "save_document": return {id:await rpc("save_commercial_document",{document:command.document??null,deal:command.deal??null,contact:command.contact??null,document_kind:command.kind,content:command.content,expected:command.expected??null,request:command.request})};
    case "approve_document": return {id:await rpc("approve_commercial_proposal",{document:command.document,expected:command.expected})};
    case "save_studio_quote": {
      const {document,expected,request,contact,asset,title,expires_on,lines} = command;
      if ((Boolean(document)!==Boolean(expected)) || lines.reduce((total,line)=>total+line.quantity*line.unit_cents,0)>maximumDealCents) {
        throw new ApiError("invalid");
      }
      return {id:await rpc("save_studio_quote",{document:document??null,expected:expected??null,request,contact,asset,title,expires_on,lines})};
    }
    case "share_studio_quote": {
      const origin = siteOrigin() ?? (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://127.0.0.1:3000");
      if (!origin) throw new ApiError("unavailable");
      const issued = await rpc("issue_studio_quote_link",{document:command.document,expected:command.expected,require_phone:command.channel==="whatsapp"}) as {token:unknown;phone:string|null};
      return {url:`${origin}/o/${parse(quoteToken,issued.token)}`,phone:issued.phone};
    }
    case "save_template": return verified(await client.from("commercial_document_templates").insert({organization_id:org,name:command.title,kind:command.kind,scope:command.scope,items:command.items,terms:command.terms}).select("id").single());
  }
}
