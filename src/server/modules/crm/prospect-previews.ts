import "server-only";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { ApiError, parse } from "@/server/core/api";
import { minuteLimit } from "@/server/core/rate-limit";
import { organizationAccess } from "@/server/modules/organizations/access";
import { prospectCommand, prospectFields, prospectPreview, validateProspectLink } from "@/features/commercial/prospect-preview";
import { importProspect, prospectSimulationProvider } from "./prospect-import";

const table = "commercial_prospect_previews";
const columns = "id,status,source,source_url,import_state,consulted_on,business_name,services,address,hours,sourced_fields,preparation_seconds,mode,advanced_to_pilot";
const limitRead = minuteLimit(90);
const limitWrite = minuteLimit(25);

function checked<T>({ data, error }: { data: T; error: { code: string } | null }): T {
  if (!error) return data;
  if (error.code === "42501") throw new ApiError("forbidden");
  if (error.code === "23503") throw new ApiError("not_found");
  if (error.code === "23505") throw new ApiError("conflict");
  if (error.code === "23514") throw new ApiError("invalid");
  throw new ApiError("unavailable");
}

function requirePreview(data: unknown) {
  if (!data) throw new ApiError("not_found");
  return prospectPreview.parse(data);
}

export async function reviewedProspectPreview(organization: string, leadId: string) {
  const lead = parse(z.uuid(), leadId);
  const { client, organizationId, userId } = await organizationAccess(organization, "read");
  limitRead(userId);
  const result = await client.from(table).select(columns)
    .eq("organization_id", organizationId).eq("lead_id", lead).eq("status", "reviewed").maybeSingle();
  return requirePreview(checked(result));
}

export async function manageProspectPreview(organization: string, input: unknown) {
  const command = parse(prospectCommand, input);
  const { client, organizationId, userId } = await organizationAccess(organization, command.action === "read" ? "read" : "write");
  const { lead } = command;
  const previews = client.from(table);
  if (command.action === "read") {
    limitRead(userId);
    const result = await previews.select(columns).eq("organization_id", organizationId).eq("lead_id", lead).maybeSingle();
    const data = checked(result);
    return data ? prospectPreview.parse(data) : null;
  }

  limitWrite(userId);
  if (command.action === "create") {
    const link = validateProspectLink(command.link);
    if (!link) throw new ApiError("invalid");
    const target = await client.from("commercial_leads").select("id").eq("organization_id", organizationId)
      .eq("id", lead).is("archived_at", null).maybeSingle();
    if (!checked(target)) throw new ApiError("not_found");
    const provider = prospectSimulationProvider();
    const key = process.env.SAINTS_PROSPECT_SIMULATOR_SERVICE_KEY;
    const simulator = provider && key && process.env.SAINTS_PROSPECT_IMPORT === "simulated"
      ? createClient(provider, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
      : null;
    const imported = await importProspect(link, Boolean(simulator));
    const base = {
      organization_id: organizationId, lead_id: lead, source: link.source, source_url: link.url,
    };
    if (simulator && imported.state === "simulated") {
      const simulated = await simulator.rpc("create_simulated_prospect_preview", {
        requested_organization: organizationId, requested_lead: lead, actor: userId,
        requested_source: link.source, requested_url: link.url, consultation: imported.consultedOn,
        values_from_source: imported.values,
        field_origins: prospectFields.filter(({ key }) => Boolean(imported.values[key])).map(({ key }) => key),
      }).select(columns).single();
      if (!simulated.error) return requirePreview(simulated.data);
      if (["42501", "23503", "23505"].includes(simulated.error.code)) checked(simulated);
    }
    const import_state = imported.state === "simulated" ? "unavailable" : imported.state;
    const result = await previews.insert({ ...base, import_state }).select(columns).single();
    return requirePreview(checked(result));
  }

  if (command.action === "delete") {
    const result = await previews.delete().eq("organization_id", organizationId).eq("lead_id", lead)
      .eq("id", command.id).select("id").maybeSingle();
    if (!checked(result)) throw new ApiError("not_found");
    return null;
  }

  const query = command.action === "review"
    ? previews.update({ ...command.values, status: "reviewed" }).eq("status", "draft")
    : previews.update({ advanced_to_pilot: command.advanced }).eq("status", "reviewed");
  const result = await query.eq("organization_id", organizationId).eq("lead_id", lead).eq("id", command.id)
    .select(columns).maybeSingle();
  return requirePreview(checked(result));
}
