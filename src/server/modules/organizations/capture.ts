import "server-only";
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { authConfiguration } from "@/config/environment";
import { captureCommand, captureContent, captureSlug } from "@/features/capture/contracts";
import { supabaseFetch } from "@/lib/supabase-fetch";
import { ApiError, parse } from "@/server/core/api";
import { minuteLimit } from "@/server/core/rate-limit";
import { organizationAccess } from "./access";

const pageFields = "slug,status,revision,approved_revision,published_revision,published_at";
const publicFields = "business_name,services,hours,location,whatsapp_number,whatsapp_message";
const eventOriginLimit = minuteLimit(600);
const eventSlugLimit = minuteLimit(90);

export type CapturePageInfo = {
  slug: string | null;
  status: "draft" | "approved" | "published" | "withdrawn";
  revision: number;
  approved_revision: number | null;
  published_revision: number | null;
  published_at: string | null;
};

export type ReviewedProspect = {
  id: string; business_name: string; services: string; hours: string; location: string;
};

export function missingCaptureSchema(code?: string) {
  return ["42P01", "42703", "PGRST204", "PGRST205"].includes(code ?? "");
}

function publicClient(key?: string) {
  const config = authConfiguration();
  if (!config) throw new ApiError("unavailable");
  return createClient(config.provider, key ?? config.key, {
    global: { fetch: supabaseFetch },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export async function publishedCapture(slug: string) {
  if (!captureSlug.safeParse(slug).success || !authConfiguration()) return null;
  const { data, error } = await publicClient().rpc("read_published_capture_page", { requested_slug: slug });
  if (error?.code === "PGRST202") return null;
  if (error) throw new ApiError("unavailable");
  return data ? captureContent.parse(data) : null;
}

export async function draftCapture(organization: string) {
  const { client, organizationId } = await organizationAccess(organization, "settings");
  const result = await client.from("organization_business_profiles").select(publicFields).eq("organization_id", organizationId).maybeSingle();
  if (missingCaptureSchema(result.error?.code)) return null;
  if (result.error) throw new ApiError("unavailable");
  return result.data ? captureContent.parse(result.data) : null;
}

export async function captureDashboard(organization: string, includeProspects: boolean) {
  const { client, organizationId } = await organizationAccess(organization, "settings");
  const [page, totals, prospects] = await Promise.all([
    client.from("capture_pages").select(pageFields).eq("organization_id", organizationId).maybeSingle(),
    client.rpc("read_capture_totals", { requested_org: organizationId }),
    includeProspects ? client.from("commercial_prospect_previews")
      .select("id,business_name,services,hours,address,sourced_fields")
      .eq("organization_id", organizationId).eq("status", "reviewed").order("reviewed_at", { ascending: false }).limit(20) : null,
  ]);
  if (page.error) throw new ApiError("unavailable");
  const reviewed = (prospects?.data ?? []).map(item => {
    const field = (name: "business_name" | "services" | "hours" | "address") =>
      item.sourced_fields.includes(name) ? "" : item[name];
    return { id: item.id, business_name: field("business_name"), services: field("services"), hours: field("hours"), location: field("address") } as ReviewedProspect;
  }).filter(item => item.business_name || item.services || item.hours || item.location);
  return {
    page: page.data as CapturePageInfo | null, prospects: reviewed,
    totals: totals.error ? null : totals.data as { visits: number; whatsapp_clicks: number },
    metricsAvailable: Boolean(process.env.SAINTS_CAPTURE_METRICS_SERVICE_KEY),
    prospectUnavailable: Boolean(prospects?.error && !missingCaptureSchema(prospects.error.code)),
  };
}

export async function updateCapture(organization: string, input: unknown) {
  const command = parse(captureCommand, input);
  const { client, organizationId } = await organizationAccess(organization, "write");
  const slug = command.operation === "publish" ? "p-" + randomBytes(12).toString("hex") : null;
  const { error } = await client.rpc("change_capture_page", {
    requested_org: organizationId, operation: command.operation, expected_page: command.expectedPage,
    expected_profile: command.expectedProfile, candidate_slug: slug,
  });
  if (!error) return;
  if (error.code === "42501") throw new ApiError("forbidden");
  if (["23505", "40001"].includes(error.code)) throw new ApiError("conflict");
  if (["22023", "23514"].includes(error.code)) throw new ApiError("invalid");
  throw new ApiError("unavailable");
}

export async function countCaptureEvent(slug: string, kind: "visit" | "whatsapp_click", origin: string, agent: string) {
  if (!captureSlug.safeParse(slug).success) throw new ApiError("not_found");
  if (!agent || /bot\b|crawler|spider|slurp|facebookexternalhit|preview|curl\/|wget\//iu.test(agent)) return;
  eventOriginLimit(origin);
  eventSlugLimit(slug);
  const key = process.env.SAINTS_CAPTURE_METRICS_SERVICE_KEY;
  if (!key) throw new ApiError("unavailable");
  const { data, error } = await publicClient(key).rpc("record_capture_event", { requested_slug: slug, event_kind: kind });
  if (error) throw new ApiError("unavailable");
  if (data !== true) throw new ApiError("not_found");
}
