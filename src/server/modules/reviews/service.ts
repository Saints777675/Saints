import "server-only";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { authConfiguration } from "@/config/environment";
import { siteOrigin } from "@/config/site";
import {
  parseGoogleReviewUrl,
  privateFeedbackInput,
} from "@/features/reviews/validation";
import { supabaseFetch } from "@/lib/supabase-fetch";
import { ApiError, parse } from "@/server/core/api";
import { minuteLimit } from "@/server/core/rate-limit";
import { organizationAccess } from "@/server/modules/organizations/access";
import { readBusinessProfile } from "@/server/modules/organizations/business-profile";
import {
  externalReviewChannelHomologated,
  reviewSimulationAllowed,
  simulatedReviewTransport,
} from "./transport";

const limitRead = minuteLimit(120);
const limitWrite = minuteLimit(35);
const limitPublicClick = minuteLimit(60);
const limitPublicFeedback = minuteLimit(15);

const uuid = z.uuid();
const tokenSchema = z.string().regex(/^[a-f0-9]{32,64}$/);
const dateSchema = z.iso.date().refine(value => value >= "1900-01-01" && value <= "9999-12-31");

export type ReviewInvite = {
  id: string;
  organization_id: string;
  crm_id: string;
  opportunity_id: string;
  contact_id: string | null;
  contact_label: string;
  opportunity_title: string;
  public_token: string;
  channel: "manual" | "simulated";
  status: "pending" | "sent" | "failed" | "cancelled";
  invite_text: string;
  destination_url: string;
  confirmed_by_label: string;
  confirmed_at: string | null;
  sent_at: string | null;
  manual_consent_confirmed_at: string | null;
  expired: boolean;
  failure_reason: string;
  click_count: number;
  simulated_click_count: number;
  last_clicked_at: string | null;
  created_at: string;
};

export type ReviewPrivateFeedback = {
  id: string;
  invite_id: string;
  contact_id: string | null;
  category: string;
  message: string;
  created_at: string;
};

export type ReviewSnapshot = {
  id: string;
  recorded_on: string;
  public_review_count: number;
  source_note: string;
  created_at: string;
};

export type ReviewOptOut = {
  contact_id: string;
  reason: string;
  opted_out_at: string;
};

export type ReviewsWorkspacePayload = {
  available: boolean;
  externalChannelHomologated: boolean;
  simulationAllowed: boolean;
  selectedContactId: string | null;
  config: {
    businessName: string;
    googleReviewUrl: string;
    enabled: boolean;
    minIntervalDays: number;
    autoOnWon: boolean;
  };
  summary: {
    sent: number;
    simulatedSent: number;
    pending: number;
    failed: number;
    cancelled: number;
    clicks: number;
    simulatedClicks: number;
    privateFeedbacks: number;
  };
  invites: ReviewInvite[];
  privateFeedbacks: ReviewPrivateFeedback[];
  snapshots: ReviewSnapshot[];
  optOuts: ReviewOptOut[];
};

const reviewCommand = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("prepare"),
    crmId: uuid,
    opportunityId: uuid,
    idempotencyKey: uuid,
  }),
  z.strictObject({
    action: z.literal("confirm_manual_send"),
    inviteId: uuid,
    permissionConfirmed: z.literal(true),
  }),
  z.strictObject({
    action: z.literal("retry"),
    inviteId: uuid,
    simulateFailure: z.boolean().optional(),
  }),
  z.strictObject({
    action: z.literal("cancel"),
    inviteId: uuid,
  }),
  z.strictObject({
    action: z.literal("set_opt_out"),
    contactId: uuid,
    enabled: z.boolean(),
    reason: z.string().trim().max(240).optional(),
  }),
  z.strictObject({
    action: z.literal("delete_contact_history"),
    contactId: uuid,
  }),
  z.strictObject({
    action: z.literal("record_snapshot"),
    recordedOn: dateSchema,
    publicReviewCount: z.int().min(0).max(10_000_000),
    sourceNote: z.string().trim().min(2).max(140),
  }),
]);

function mapRpcError(error: { code?: string; message?: string } | null): never {
  if (!error) throw new ApiError("unavailable");
  if (error.code === "42501") throw new ApiError("forbidden");
  if (error.code === "P0002" || error.code === "23503") throw new ApiError("not_found");
  if (error.code === "23505" || error.code === "40001") throw new ApiError("conflict");
  if (error.code === "22023" || error.code === "23514") throw new ApiError("invalid");
  throw new ApiError("unavailable");
}

function relationMissing(error: { code?: string } | null) {
  return Boolean(error && ["42P01", "42703", "PGRST204", "PGRST205"].includes(error.code ?? ""));
}

function anonClient() {
  const config = authConfiguration();
  if (!config) return null;
  return createClient(config.provider, config.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: supabaseFetch },
  });
}

function inviteForWorkspace(invite: Omit<ReviewInvite, "expired">): ReviewInvite {
  const origin = siteOrigin();
  const route = `/r/${invite.public_token}`;
  return {
    ...invite,
    expired: Date.now() - Date.parse(invite.sent_at ?? invite.created_at) > 30 * 86_400_000,
    invite_text: origin ? invite.invite_text.replaceAll(`: ${route}`, `: ${origin}${route}`) : invite.invite_text,
  };
}

const emptySummary = { sent: 0, simulatedSent: 0, pending: 0, failed: 0, cancelled: 0, clicks: 0, simulatedClicks: 0, privateFeedbacks: 0 };

export async function listOrganizationReviews(orgId: string, opportunityId?: string | null, contactId?: string | null): Promise<ReviewsWorkspacePayload> {
  const { client, organizationId, userId } = await organizationAccess(orgId, "read");
  limitRead(userId);
  const selectedDeal = opportunityId ? parse(uuid, opportunityId) : undefined;
  let selectedContactId = contactId ? parse(uuid, contactId) : null;
  if (selectedDeal) {
    const deal = await client.from("crm_opportunities").select("contact_id")
      .eq("organization_id", organizationId).eq("id", selectedDeal).maybeSingle();
    if (deal.error && !relationMissing(deal.error)) throw new ApiError("unavailable");
    selectedContactId = deal.data?.contact_id ?? null;
  }

  const profileResult = await readBusinessProfile(client, organizationId);
  const profile = profileResult.profile;
  const config = {
    businessName: profile?.business_name ?? "",
    googleReviewUrl: profile?.google_review_url ?? "",
    enabled: Boolean(profile?.google_reviews_enabled),
    minIntervalDays: profile?.google_reviews_min_interval_days ?? 30,
    autoOnWon: Boolean(profile?.google_reviews_auto_on_won),
  };

  let invitesQuery = client
    .from("google_review_invites")
    .select(
      "id,organization_id,crm_id,opportunity_id,contact_id,contact_label,opportunity_title,public_token,channel,status,invite_text,destination_url,confirmed_by_label,confirmed_at,sent_at,manual_consent_confirmed_at,failure_reason,click_count,simulated_click_count,last_clicked_at,created_at",
    )
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(60);
  if (selectedDeal) {
    invitesQuery = invitesQuery.eq("opportunity_id", selectedDeal);
  } else if (selectedContactId) {
    invitesQuery = invitesQuery.eq("contact_id", selectedContactId);
  }
  const optOutsQuery = client.from("google_review_opt_outs")
    .select("contact_id,reason,opted_out_at").eq("organization_id", organizationId);

  const [invitesRes, feedbackRes, snapshotsRes, optOutsRes, summaryRes] = await Promise.all([
    invitesQuery,
    client
      .from("google_review_private_feedback")
      .select("id,invite_id,contact_id,category,message,created_at")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(40),
    client
      .from("google_review_snapshots")
      .select("id,recorded_on,public_review_count,source_note,created_at")
      .eq("organization_id", organizationId)
      .order("recorded_on", { ascending: false })
      .limit(24),
    selectedContactId ? optOutsQuery.eq("contact_id", selectedContactId) : optOutsQuery.limit(200),
    client.rpc("read_google_review_summary", { p_org: organizationId, p_opportunity_id: selectedDeal ?? null }),
  ]);

  if ([invitesRes.error, feedbackRes.error, snapshotsRes.error, optOutsRes.error, summaryRes.error].some(relationMissing)
      || summaryRes.error?.code === "PGRST202") {
    return {
      available: false,
      externalChannelHomologated: externalReviewChannelHomologated,
      simulationAllowed: reviewSimulationAllowed(),
      selectedContactId,
      config,
      summary: emptySummary,
      invites: [],
      privateFeedbacks: [],
      snapshots: [],
      optOuts: [],
    };
  }
  if (invitesRes.error || feedbackRes.error || snapshotsRes.error || optOutsRes.error || summaryRes.error) {
    throw new ApiError("unavailable");
  }

  const invites = ((invitesRes.data ?? []) as ReviewInvite[]).map(inviteForWorkspace);
  const privateFeedbacks = (feedbackRes.data ?? []) as ReviewPrivateFeedback[];
  const snapshots = (snapshotsRes.data ?? []) as ReviewSnapshot[];
  const optOuts = (optOutsRes.data ?? []) as ReviewOptOut[];

  const summary = (summaryRes.data ?? emptySummary) as ReviewsWorkspacePayload["summary"];

  return {
    available: profileResult.reviewsAvailable,
    externalChannelHomologated: externalReviewChannelHomologated,
    simulationAllowed: reviewSimulationAllowed(),
    selectedContactId,
    config,
    summary,
    invites,
    privateFeedbacks,
    snapshots,
    optOuts,
  };
}

export async function executeReviewCommand(orgId: string, rawInput: unknown) {
  const command = parse(reviewCommand, rawInput);
  const accessKind = command.action === "delete_contact_history" ? "delete" : "write";
  const { client, organizationId, userId } = await organizationAccess(orgId, accessKind);
  limitWrite(userId);

  switch (command.action) {
    case "prepare": {
      if (!siteOrigin()) throw new ApiError("unavailable");
      const { data, error } = await client.rpc("prepare_google_review_invite", {
        p_org: organizationId,
        p_crm_id: command.crmId,
        p_opportunity_id: command.opportunityId,
        p_idempotency_key: command.idempotencyKey,
      });
      if (error) mapRpcError(error);
      return { invite: inviteForWorkspace(data as ReviewInvite) };
    }

    case "confirm_manual_send": {
      const { data, error } = await client.rpc("transition_google_review_invite", {
        p_org: organizationId,
        p_invite_id: command.inviteId,
        p_next_status: "sent",
        p_channel: "manual",
        p_failure_reason: "",
        p_permission_confirmed: command.permissionConfirmed,
      });
      if (error) mapRpcError(error);
      return { invite: inviteForWorkspace(data as ReviewInvite) };
    }

    case "retry": {
      if (!reviewSimulationAllowed()) {
        throw new ApiError("forbidden");
      }
      const { data: existing, error: fetchError } = await client
        .from("google_review_invites")
        .select("id,invite_text,status")
        .eq("organization_id", organizationId)
        .eq("id", command.inviteId)
        .maybeSingle();
      if (fetchError) throw new ApiError("unavailable");
      if (!existing) throw new ApiError("not_found");
      if (!["pending", "failed"].includes(existing.status)) throw new ApiError("invalid");

      const delivery = await simulatedReviewTransport.send({
        inviteText: existing.invite_text,
        simulateFailure: Boolean(command.simulateFailure),
      });
      const { data, error } = await client.rpc("transition_google_review_invite", {
        p_org: organizationId,
        p_invite_id: command.inviteId,
        p_next_status: delivery.status,
        p_channel: delivery.channel,
        p_failure_reason: delivery.failureReason,
      });
      if (error) mapRpcError(error);
      return { invite: inviteForWorkspace(data as ReviewInvite) };
    }

    case "cancel": {
      const { data, error } = await client.rpc("transition_google_review_invite", {
        p_org: organizationId,
        p_invite_id: command.inviteId,
        p_next_status: "cancelled",
        p_channel: null,
        p_failure_reason: "",
      });
      if (error) mapRpcError(error);
      return { invite: inviteForWorkspace(data as ReviewInvite) };
    }

    case "set_opt_out": {
      const { data, error } = await client.rpc("set_google_review_opt_out", {
        p_org: organizationId,
        p_contact_id: command.contactId,
        p_enabled: command.enabled,
        p_reason: command.reason ?? "",
      });
      if (error) mapRpcError(error);
      return { optedOut: Boolean(data) };
    }

    case "delete_contact_history": {
      const { data, error } = await client.rpc("delete_contact_review_history", {
        p_org: organizationId,
        p_contact_id: command.contactId,
      });
      if (error) mapRpcError(error);
      return { removed: Number(data ?? 0) };
    }

    case "record_snapshot": {
      const { data, error } = await client.rpc("record_google_review_snapshot", {
        p_org: organizationId,
        p_recorded_on: command.recordedOn,
        p_public_review_count: command.publicReviewCount,
        p_source_note: command.sourceNote,
      });
      if (error) mapRpcError(error);
      return { snapshot: data as ReviewSnapshot };
    }
  }
}

export async function resolvePublicReviewClick(rawToken: string): Promise<string | null> {
  const parsed = tokenSchema.safeParse(rawToken);
  if (!parsed.success) return null;
  limitPublicClick(parsed.data);

  const client = anonClient();
  if (!client) return null;
  const { data, error } = await client.rpc("resolve_google_review_click", { p_token: parsed.data });
  if (error || typeof data !== "string") return null;
  return parseGoogleReviewUrl(data);
}

export async function readPublicReviewLanding(rawToken: string): Promise<{
  businessName: string;
  destinationUrl: string;
  feedbackSubmitted: boolean;
} | null> {
  const parsed = tokenSchema.safeParse(rawToken);
  if (!parsed.success) return null;
  const client = anonClient();
  if (!client) return null;
  const { data, error } = await client.rpc("read_google_review_landing", { p_token: parsed.data });
  if (error || !data || typeof data !== "object") return null;
  const row = data as { business_name?: unknown; destination_url?: unknown; feedback_submitted?: unknown };
  if (typeof row.business_name !== "string" || typeof row.destination_url !== "string") return null;
  const safeDestination = parseGoogleReviewUrl(row.destination_url);
  if (!safeDestination) return null;
  return {
    businessName: row.business_name,
    destinationUrl: safeDestination,
    feedbackSubmitted: Boolean(row.feedback_submitted),
  };
}

export async function submitPublicPrivateFeedback(rawToken: string, rawBody: unknown) {
  const token = parse(tokenSchema, rawToken);
  limitPublicFeedback(token);
  const input = parse(privateFeedbackInput, rawBody);

  const client = anonClient();
  if (!client) throw new ApiError("unavailable");
  const { data, error } = await client.rpc("submit_google_review_private_feedback", {
    p_token: token,
    p_category: input.category,
    p_message: input.message,
  });
  if (error) mapRpcError(error);
  const row = data as { saved?: unknown; destination_url?: unknown } | null;
  const destinationUrl = typeof row?.destination_url === "string" ? parseGoogleReviewUrl(row.destination_url) : null;
  return {
    saved: Boolean(row?.saved),
    destinationUrl,
  };
}
