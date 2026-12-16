import "server-only";
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { authConfiguration } from "@/config/environment";
import { siteOrigin } from "@/config/site";
import {
  buildNeutralReviewInviteText,
  checkInviteNeutrality,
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
  selectReviewTransport,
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
  failure_reason: string;
  click_count: number;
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
  config: {
    businessName: string;
    googleReviewUrl: string;
    enabled: boolean;
    minIntervalDays: number;
    autoOnWon: boolean;
  };
  summary: {
    sent: number;
    pending: number;
    failed: number;
    cancelled: number;
    clicks: number;
    privateFeedbacks: number;
  };
  invites: ReviewInvite[];
  privateFeedbacks: ReviewPrivateFeedback[];
  snapshots: ReviewSnapshot[];
  optOuts: ReviewOptOut[];
};

const reviewCommand = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("prepare_or_send"),
    crmId: uuid,
    opportunityId: uuid,
    idempotencyKey: uuid,
    mode: z.enum(["pending", "manual", "simulated"]),
    simulateFailure: z.boolean().optional(),
    customText: z.string().trim().max(1200).optional(),
  }),
  z.strictObject({
    action: z.literal("retry"),
    inviteId: uuid,
    mode: z.enum(["manual", "simulated"]),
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

function buildLinksForToken(token: string) {
  const origin = siteOrigin() ?? "";
  return {
    reviewLink: `${origin}/r/${token}`,
    feedbackLink: `${origin}/r/${token}/feedback`,
  };
}

export async function listOrganizationReviews(orgId: string, opportunityId?: string): Promise<ReviewsWorkspacePayload> {
  const { client, organizationId, userId } = await organizationAccess(orgId, "read");
  limitRead(userId);
  const selectedDeal = opportunityId ? parse(uuid, opportunityId) : undefined;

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
      "id,organization_id,crm_id,opportunity_id,contact_id,contact_label,opportunity_title,public_token,channel,status,invite_text,destination_url,confirmed_by_label,confirmed_at,sent_at,failure_reason,click_count,last_clicked_at,created_at",
    )
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(60);
  if (selectedDeal) {
    invitesQuery = invitesQuery.eq("opportunity_id", selectedDeal);
  }

  const [invitesRes, feedbackRes, snapshotsRes, optOutsRes] = await Promise.all([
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
    client
      .from("google_review_opt_outs")
      .select("contact_id,reason,opted_out_at")
      .eq("organization_id", organizationId)
      .limit(200),
  ]);

  if ([invitesRes.error, feedbackRes.error, snapshotsRes.error, optOutsRes.error].some(relationMissing)) {
    return {
      available: false,
      externalChannelHomologated: externalReviewChannelHomologated,
      simulationAllowed: reviewSimulationAllowed(),
      config,
      summary: { sent: 0, pending: 0, failed: 0, cancelled: 0, clicks: 0, privateFeedbacks: 0 },
      invites: [],
      privateFeedbacks: [],
      snapshots: [],
      optOuts: [],
    };
  }
  if (invitesRes.error || feedbackRes.error || snapshotsRes.error || optOutsRes.error) {
    throw new ApiError("unavailable");
  }

  const invites = (invitesRes.data ?? []) as ReviewInvite[];
  const privateFeedbacks = (feedbackRes.data ?? []) as ReviewPrivateFeedback[];
  const snapshots = (snapshotsRes.data ?? []) as ReviewSnapshot[];
  const optOuts = (optOutsRes.data ?? []) as ReviewOptOut[];

  const summary = {
    sent: invites.filter(item => item.status === "sent").length,
    pending: invites.filter(item => item.status === "pending").length,
    failed: invites.filter(item => item.status === "failed").length,
    cancelled: invites.filter(item => item.status === "cancelled").length,
    clicks: invites.reduce((total, item) => total + (item.click_count ?? 0), 0),
    privateFeedbacks: privateFeedbacks.length,
  };

  return {
    available: profileResult.reviewsAvailable,
    externalChannelHomologated: externalReviewChannelHomologated,
    simulationAllowed: reviewSimulationAllowed(),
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
    case "prepare_or_send": {
      if (command.mode === "simulated" && !reviewSimulationAllowed()) {
        throw new ApiError("forbidden");
      }
      const [{ profile }, dealRes] = await Promise.all([
        readBusinessProfile(client, organizationId),
        client
          .from("crm_opportunities")
          .select("id,contact,outcome")
          .eq("organization_id", organizationId)
          .eq("crm_id", command.crmId)
          .eq("id", command.opportunityId)
          .maybeSingle(),
      ]);
      if (dealRes.error) throw new ApiError("unavailable");
      if (!dealRes.data) throw new ApiError("not_found");
      if (dealRes.data.outcome !== "won") throw new ApiError("invalid");
      if (!profile?.google_reviews_enabled || !parseGoogleReviewUrl(profile.google_review_url)) {
        throw new ApiError("invalid");
      }

      const publicToken = randomBytes(24).toString("hex");
      const { reviewLink, feedbackLink } = buildLinksForToken(publicToken);
      const inviteText = command.customText
        ? command.customText
        : buildNeutralReviewInviteText({
            businessName: profile.business_name,
            contactName: dealRes.data.contact,
            reviewLink,
            feedbackLink,
          });
      if (!checkInviteNeutrality(inviteText)) {
        throw new ApiError("invalid");
      }

      let status: "pending" | "sent" | "failed" = "pending";
      let channel: "manual" | "simulated" = "manual";
      let failureReason = "";

      if (command.mode !== "pending") {
        const transport = selectReviewTransport(command.mode);
        const delivery = await transport.send({
          inviteText,
          simulateFailure: Boolean(command.simulateFailure),
        });
        status = delivery.status;
        channel = delivery.channel;
        failureReason = delivery.failureReason;
      }

      const { data, error } = await client.rpc("create_google_review_invite", {
        p_org: organizationId,
        p_crm_id: command.crmId,
        p_opportunity_id: command.opportunityId,
        p_idempotency_key: command.idempotencyKey,
        p_channel: channel,
        p_status: status,
        p_invite_text: inviteText,
        p_failure_reason: failureReason,
        p_public_token: publicToken,
      });
      if (error) mapRpcError(error);
      return { invite: data as ReviewInvite };
    }

    case "retry": {
      if (command.mode === "simulated" && !reviewSimulationAllowed()) {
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

      const transport = selectReviewTransport(command.mode);
      const delivery = await transport.send({
        inviteText: existing.invite_text,
        simulateFailure: Boolean(command.simulateFailure),
      });
      const { data, error } = await client.rpc("update_google_review_invite_status", {
        p_org: organizationId,
        p_invite_id: command.inviteId,
        p_next_status: delivery.status,
        p_channel: delivery.channel,
        p_failure_reason: delivery.failureReason,
      });
      if (error) mapRpcError(error);
      return { invite: data as ReviewInvite };
    }

    case "cancel": {
      const { data, error } = await client.rpc("update_google_review_invite_status", {
        p_org: organizationId,
        p_invite_id: command.inviteId,
        p_next_status: "cancelled",
        p_channel: null,
        p_failure_reason: "",
      });
      if (error) mapRpcError(error);
      return { invite: data as ReviewInvite };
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
