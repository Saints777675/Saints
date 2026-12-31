import { z } from "@/lib/validation.mjs";
import { saveStudioQuote, shareStudioQuote } from "./studio-quote-contract";
import { configuration } from "@/features/crm/templates";
import { maximumDealCents } from "./deal-money";
import { vehicleInput } from "./customer-assets";

const text = (max: number) => z.string().trim().max(max);
const name = (max: number) => text(max).min(1);
const email = z.union([z.literal(""), z.email().max(254)]).transform(value => value.toLowerCase());
const url = z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(300).refine(value=>{
  const parsed=new URL(value);
  return !parsed.username&&!parsed.password&&!/\s/.test(value);
})]);
const id = z.uuid();
const date = z.iso.date().refine(value => value >= "1900-01-01").nullable();
const revision = z.int().min(1).max(2147483647);
const money = z.int().min(0).max(maximumDealCents);
const tags = z.array(name(32)).max(8);
const scoreKeys = ["fit", "need", "information", "relationship", "interest"] as const;
export const scoring = { fit:"Compatibilidade", need:"Necessidade identificada", information:"Dados disponíveis", relationship:"Histórico de contato", interest:"Interesse demonstrado" } as const;
export const defaultWeights = { fit:25, need:25, information:10, relationship:15, interest:25 };
const points = z.int().min(0).max(100);
const weights = z.strictObject({ fit:points, need:points, information:points, relationship:points, interest:points }).refine(data => Object.values(data).some(Boolean));
const flags = z.strictObject({ fit:z.boolean(), need:z.boolean(), information:z.boolean(), relationship:z.boolean(), interest:z.boolean() });
export const leadStates = { new:"Novo", qualifying:"Em qualificação", contacted:"Contatado", qualified:"Qualificado", disqualified:"Desqualificado" } as const;
export const presenceLabels = {found:"Site encontrado",not_found_at_source:"Site não encontrado na fonte consultada",inconclusive:"Informação inconclusiva"} as const;
export const documentKinds = ["proposal","quote","report","contract","document"] as const;
export const commercialViews = ["leads","opportunities","proposals","activities","contacts","documents","follow-ups"] as const;
export type CommercialView = typeof commercialViews[number];
export type ScoreWeights = typeof defaultWeights;

export function leadScore(input: Partial<Record<keyof ScoreWeights, boolean>>, values: ScoreWeights) {
  const contributing = scoreKeys.filter(key => input[key] && values[key] > 0);
  const score = contributing.reduce((sum,key) => sum + values[key],0);
  return { percent: Math.round(score / Object.values(values).reduce((sum,point)=> sum+point,0) * 100), reasons:contributing.map(key => scoring[key]) };
}

export const csvLead = z.strictObject({ name:name(90), email, company:text(120), phone:text(40), source:text(80), segment:text(80), location:text(120), website:url, linkedin:url, tags });
const lead = csvLead.extend({
  list_name:text(80), presence:z.enum(["found","not_found_at_source","inconclusive"]), evidence_source:text(180), consulted_on:date,
  status:z.enum(["new","qualifying","contacted","qualified","disqualified"]), owner_id:id.nullable(), next_contact:date,
  next_action:text(140), notes:text(2000), score_inputs:flags,
}).refine(data => data.presence === "inconclusive" || (Boolean(data.evidence_source && data.consulted_on) && (data.presence === "found" ? Boolean(data.website) : !data.website)));

const contact = z.strictObject({ name:name(90), email, phone:text(40), company:text(120), customer:z.boolean() });
const deal = z.strictObject({
  title:name(90), contact_id:id, stage:name(40), amount_cents:money.nullable(), owner_id:id.nullable(), expected_close:date, next_contact:date,
  next_action:text(140), loss_reason:text(240), notes:text(2000), tags, custom_fields:z.record(name(40), text(250)).refine(data => Object.keys(data).length <= 8),
});

const layout = z.enum(["board","table","list"]);
export const dealColumns = ["contact","amount_cents","owner_id","expected_close","next_contact","outcome"] as const;
export const viewSettings = z.strictObject({
  layout, group:z.enum(["stage","owner","outcome"]), columns:z.array(z.enum(dealColumns)).min(1).max(dealColumns.length),
  funnel:id.optional(), stage:text(40).optional(), outcome:z.enum(["open","won","lost"]).optional(), owner:id.optional(), favorite:z.boolean().optional(),
  sort:z.enum(["recent","name","close","value"]), archive:z.boolean().optional(),
});
export type ViewSettings = z.infer<typeof viewSettings>;
export const dealAmountTotals = z.strictObject({
  stage:name(40),outcome:z.enum(["open","won","lost"]),deals:z.int().nonnegative(),
  amount_cents:z.int().nonnegative(),confirmed_deals:z.int().nonnegative(),confirmed_cents:z.int().nonnegative(),
}).array();
export type DealAmountTotals = z.infer<typeof dealAmountTotals>;
const documentKind = z.enum(documentKinds);
export const commercialDocument = z.strictObject({
  title:name(120), scope:text(1500), items:text(1500), terms:text(1000), brand:text(120), client_name:text(120).default(""),
  amount_cents:money, discount_cents:money, expires_on:date, logo:z.union([z.literal(""),z.string().max(12000).regex(/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/)]).default(""),
}).refine(data => data.discount_cents <= data.amount_cents);
export type DocumentSnapshot = z.infer<typeof commercialDocument>;
export const commercialQuery = z.strictObject({
  view:z.enum(commercialViews), id:id.optional(), page:z.coerce.number().int().min(1).max(500).default(1), q:text(80).optional(),
  funnel:id.optional(), stage:text(40).optional(), status:text(32).optional(), sort:z.enum(["recent","name","close","value"]).default("recent"),
  tag:text(32).optional(), segment:text(80).optional(), list:text(80).optional(), owner:id.optional(), company:id.optional(),
  favorite:z.enum(["true"]).optional(), archive:z.enum(["true"]).optional(), customer:z.enum(["true"]).optional(),
});
export type CommercialQuery = z.infer<typeof commercialQuery>;

export const commercialCommand = z.discriminatedUnion("action",[
  z.strictObject({action:z.literal("save_pipeline"),id:id.optional(),revision:revision.optional(),configuration:configuration.strict()}),
  z.strictObject({action:z.literal("save_lead"),id:id.optional(),revision:revision.optional(),request:id,lead}),
  z.strictObject({action:z.literal("import_leads"),rows:z.array(csvLead).min(1).max(100),confirm:z.literal(true)}),
  z.strictObject({action:z.literal("convert_lead"),id,funnel:id,stage:name(40)}),
  z.strictObject({action:z.literal("create_contact"),contact}),
  z.strictObject({action:z.literal("link_vehicle"),contact:id,vehicle:vehicleInput}),
  z.strictObject({action:z.literal("update_vehicle"),id,vehicle:vehicleInput}),
  z.strictObject({action:z.literal("update_contact"),id,name:name(90),email,phone:text(40),company_id:id.nullable(),notes:text(2000)}),
  z.strictObject({action:z.literal("save_company"),id:id.optional(),name:name(120),website:url}),
  z.strictObject({action:z.literal("save_weights"),weights}),
  z.strictObject({action:z.literal("save_deal"),id:id.optional(),revision:revision.optional(),funnel:id,deal}),
  z.strictObject({action:z.literal("move_deal"),id,revision,stage:name(40)}),
  z.strictObject({action:z.literal("set_deal_amount"),id,revision,amount_cents:money.nullable(),confirm:z.boolean()})
    .refine(input=>!input.confirm||input.amount_cents!==null),
  z.strictObject({action:z.literal("follow_deal"),id,funnel:id,revision,request:id,kind:z.enum(["complete","reschedule","won","lost","reopen"]),date,note:text(500)}),
  z.strictObject({action:z.literal("activity"),id,resource:z.enum(["lead","deal","contact"]),kind:z.enum(["note","response"]),note:name(500)}),
  z.strictObject({action:z.literal("set_flag"),id,revision:revision.optional(),resource:z.enum(["lead","deal","contact"]),flag:z.enum(["favorite","archive"]),enabled:z.boolean()}),
  z.strictObject({action:z.literal("bulk_deals"),records:z.array(z.strictObject({id,revision})).min(1).max(50),stage:name(40).optional(),archive:z.boolean().optional(),confirm:z.literal(true)}),
  z.strictObject({action:z.literal("save_view"),name:name(60),settings:viewSettings}),
  z.strictObject({action:z.literal("delete_view"),id}),
  z.strictObject({action:z.literal("save_document"),document:id.optional(),deal:id.optional(),contact:id.optional(),kind:documentKind,content:commercialDocument,expected:revision.optional(),request:id})
    .refine(({kind,content}) => (kind!=="proposal" && kind!=="quote") || Boolean(content.scope && content.items && content.terms && content.expires_on)),
  z.strictObject({action:z.literal("approve_document"),document:id,expected:revision}),
  saveStudioQuote,
  shareStudioQuote,
  z.strictObject({action:z.literal("save_template"),title:name(90),kind:documentKind,scope:text(1500),items:text(1500),terms:text(1000)}),
]);
export type CommercialCommand = z.input<typeof commercialCommand>;

export function commercialUrl(organization: string, view: CommercialView, values?: { id?:string; new?:boolean; deal?:string; offer?:boolean }) {
  const params = new URLSearchParams({organization});
  if (values?.id) params.set("id", values.id);
  if (values?.new) params.set("novo", "1");
  if (values?.deal) params.set("deal", values.deal);
  if (values?.offer) params.set("offer", "1");
  const path = view === "documents" ? "/app/administration/documents" : `/app/sales/${view}`;
  return `${path}?${params}`;
}
