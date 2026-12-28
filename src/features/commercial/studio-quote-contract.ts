import { z } from "@/lib/validation.mjs";
import { maximumDealCents } from "./deal-money";

export const studioQuoteStatus = z.enum(["draft","sent","approved","declined","expired"]);
export type StudioQuoteStatus = z.infer<typeof studioQuoteStatus>;
export const studioQuoteLabels:Record<StudioQuoteStatus,string> = {
  draft:"Rascunho",sent:"Enviado",approved:"Aprovado",declined:"Recusado",expired:"Expirado",
};
export const quoteToken = z.string().regex(/^[a-f0-9]{64}$/u);
export const publicQuoteDecision = z.strictObject({decision:z.enum(["approved","declined"])});
const amount = z.int().min(0).max(maximumDealCents);
const lineInput = z.strictObject({
  service:z.uuid(),description:z.string().trim().max(400),quantity:z.int().min(1).max(999),unit_cents:amount,
});
const expected = z.int().positive().max(2147483646);
export const saveStudioQuote = z.object({
  action:z.literal("save_studio_quote"),document:z.uuid().optional(),expected:expected.optional(),request:z.uuid(),
  contact:z.uuid(),asset:z.uuid(),title:z.string().trim().min(1).max(120),expires_on:z.iso.date(),lines:z.array(lineInput).min(1).max(20),
});
export const shareStudioQuote = z.strictObject({action:z.literal("share_studio_quote"),document:z.uuid(),expected,channel:z.enum(["whatsapp","copy"])});
export type StudioQuoteInput = z.input<typeof saveStudioQuote>;
export type QuoteLine = z.output<typeof lineInput> & {name:string};
const visibleLine = lineInput.omit({service:true}).extend({name:z.string().min(1).max(90)});
const vehicle = z.strictObject({brand:z.string(),model:z.string(),plate:z.string()});
export const quoteLinkedReservation = z.strictObject({
  box_name:z.string().min(1).max(90),
  starts_at:z.string().min(1),
  ends_at:z.string().min(1),
  status:z.enum(["pending_confirmation","confirmed","completed"]),
  time_zone:z.string().min(1).max(64),
});
export type QuoteLinkedReservation = z.output<typeof quoteLinkedReservation>;
export const approvedQuoteReceipt = z.strictObject({
  pix_key:z.string().min(1).max(77).optional(),
  reservation:quoteLinkedReservation.optional(),
});
export type ApprovedQuoteReceipt = z.output<typeof approvedQuoteReceipt>;
export const publicStudioQuote = z.strictObject({
  studio:z.string(),vehicle,lines:z.array(visibleLine).min(1).max(20),total_cents:amount,expires_on:z.iso.date(),
  status:studioQuoteStatus.exclude(["draft"]),
  pix_key:z.string().min(1).max(77).optional(),
  reservation:quoteLinkedReservation.optional(),
});
export type PublicStudioQuote = z.output<typeof publicStudioQuote>;
export type StudioQuoteRow = {
  id:string; title:string; contact_id:string; quote_asset_id:string; current_version:number; created_at:string;
  quote_sent_at:string|null; quote_decided_at:string|null; quote_expires_at:string; status:StudioQuoteStatus;
  client_name:string; expires_on:string; total_cents:number;
  quote_details:{studio:string;vehicle:z.output<typeof vehicle>;lines:QuoteLine[]};
};

export function studioQuoteUrl(organization:string, values?:{id?:string;create?:boolean;status?:StudioQuoteStatus;page?:number}) {
  const params = new URLSearchParams({organization,mode:"quotes"});
  if (values?.id) params.set("id",values.id);
  if (values?.create) params.set("novo","1");
  if (values?.status) params.set("status",values.status);
  if (values?.page && values.page>1) params.set("page",String(values.page));
  return `/app/sales/proposals?${params}`;
}
