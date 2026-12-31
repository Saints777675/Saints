import "server-only";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { z } from "@/lib/validation.mjs";
import { authConfiguration, openStudioAccessEnabled } from "@/config/environment";
import { openStudioPublicClient } from "@/server/open-studio/runtime";
import { supabaseFetch } from "@/lib/supabase-fetch";
import { ApiError, parse } from "@/server/core/api";
import { minuteLimit } from "@/server/core/rate-limit";
import { organizationAccess } from "@/server/modules/organizations/access";
import {
  approvedQuoteReceipt,
  publicQuoteDecision,
  publicStudioQuote,
  quoteLinkedReservation,
  quoteToken,
  type ApprovedQuoteReceipt,
  type StudioQuoteRow,
  type StudioQuoteStatus,
} from "@/features/commercial/studio-quote-contract";

const pageSize = 25;
const limitPublicReadByToken = minuteLimit(60);
const limitPublicReadAggregate = minuteLimit(1800);
const limitPublicDecisionByToken = minuteLimit(20);
const limitPublicDecisionAggregate = minuteLimit(360);

function tokenRateKey(token: string) {
  return createHash("sha256").update(token).digest("hex").slice(0, 24);
}

export async function readStudioQuotes(org:string, options:{id?:string;status?:StudioQuoteStatus;page:number}) {
  const {client,organizationId,segment} = await organizationAccess(org,"read",true);
  if (!segment) throw new ApiError("forbidden");
  const id = parse(z.uuid().optional(),options.id);
  const query = client.from("studio_quote_listing")
    .select("id,title,contact_id,quote_asset_id,current_version,created_at,quote_sent_at,quote_decided_at,quote_expires_at,status,client_name,expires_on,total_cents,quote_details")
    .eq("organization_id",organizationId);
  if (id) query.eq("id",id);
  else if (options.status) query.eq("status",options.status);
  const offset = id?0:(options.page-1)*pageSize;
  const {data,error} = await query.order("created_at",{ascending:false}).order("id").range(offset,offset+pageSize)
    .overrideTypes<StudioQuoteRow[],{merge:false}>();
  if (error) throw new ApiError("unavailable");
  const rows = data??[];
  if (id && !rows.length) throw new ApiError("not_found");
  return {rows:rows.slice(0,pageSize),more:rows.length>pageSize};
}

function publicClient() {
  if (openStudioAccessEnabled()) return openStudioPublicClient();
  const access = authConfiguration();
  if (!access) throw new ApiError("unavailable");
  return createClient(access.provider, access.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: supabaseFetch },
  });
}

function publicFailure(error:{code:string}) {
  return new ApiError(error.code==="P0429"?"rate_limited":"unavailable");
}

export async function readPublicStudioQuote(token:string) {
  if (!quoteToken.safeParse(token).success) return null;
  limitPublicReadByToken(tokenRateKey(token));
  limitPublicReadAggregate("public-quotes");
  const {data,error} = await publicClient().rpc("read_studio_quote_link",{token});
  if (error) throw publicFailure(error);
  return data==null?null:parse(publicStudioQuote,data);
}

const publicResult = z.union([
  z.strictObject({
    status:z.enum(["approved","declined"]),
    pix_key:z.string().min(1).max(77).optional(),
    reservation:quoteLinkedReservation.optional(),
  }),
  z.object({error:z.enum(["not_found","quote_decided","quote_expired"])}),
]);
export async function decidePublicStudioQuote(rawToken:string,body:unknown) {
  const token = parse(quoteToken,rawToken);
  limitPublicDecisionByToken(tokenRateKey(token));
  limitPublicDecisionAggregate("public-quotes");
  const {decision} = parse(publicQuoteDecision,body);
  const {data,error} = await publicClient().rpc("decide_studio_quote_link",{token,decision});
  if (error) throw publicFailure(error);
  const result = parse(publicResult,data);
  if ("error" in result) throw new ApiError(result.error);
  return result;
}

export async function readApprovedQuoteReceipt(org:string, quoteId:string):Promise<ApprovedQuoteReceipt|null> {
  const {client,organizationId,segment} = await organizationAccess(org,"read",true);
  if (!segment) throw new ApiError("forbidden");
  const documentId = parse(z.uuid(),quoteId);
  const {data,error} = await client.rpc("read_studio_quote_receipt",{
    p_org:organizationId,
    p_document_id:documentId,
  });
  if (error) {
    if (error.code==="42501") throw new ApiError("forbidden");
    throw new ApiError("unavailable");
  }
  return parse(approvedQuoteReceipt.nullable(),data??null);
}
