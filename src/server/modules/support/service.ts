import "server-only";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { parseSiteOrigin } from "@/config/environment";
import { siteOrigin } from "@/config/site";
import { quickReplyKinds, supportReplyLimit, type QuickReplyResult, type SupportEpisode, type SupportInbox, type SupportThread } from "@/features/operations/support-contract";
import { ApiError, parse } from "@/server/core/api";
import { requestSupportInference } from "@/server/modules/assistant/gemini-gateway";
import { organizationAccess } from "@/server/modules/organizations/access";
import { readBusinessProfile } from "@/server/modules/organizations/business-profile";
import { classifySupportMessage } from "./classification";
import { quickReplyText } from "./quick-reply-text";

const pageSize = 25;
const messageLimit = 1000;
const nullId = z.uuid().nullable();
const state = z.enum(["ai", "waiting_human", "human"]);
const reason = z.enum(["purchase_intent", "human_requested", "out_of_scope", "classification_unavailable"]);
const alertStatus = z.enum(["pending", "claimed", "delivered", "failed", "unknown"]);
const timestamp = z.iso.datetime({ offset: true });
const thread = z.object({
  id: z.uuid(), label: z.string(), state, assignee_id: nullId, assignee_label: z.string().nullable(),
  revision: z.number().int().positive(), hot_lead: z.boolean(), updated_at: timestamp,
});
const episode = z.object({
  id: z.uuid(), conversation_id: z.uuid(), reason, queued_at: timestamp,
  claimed_at: timestamp.nullable(), closed_at: timestamp.nullable(), alert_status: alertStatus,
});
const message = z.object({
  id: z.uuid(), role: z.enum(["customer", "assistant", "human"]), body: z.string(), created_at: timestamp,
});
const receiveResult = z.object({ duplicate: z.boolean(), episode_id: nullId, conversation_id: z.uuid() });
const claimedTurn = z.object({
  message_id: z.uuid(), body: z.string(), revision: z.number().int().positive(), claim_token: z.uuid(),
}).nullable();
const finishedTurn = z.object({ applied: z.boolean(), episode_id: nullId });
const text = z.string().trim().min(1).max(messageLimit);
const readSelection = z.object({
  page: z.coerce.number().int().min(0).max(100).default(0),
  conversationId: z.uuid().optional(),
});
const transition = { conversationId: z.uuid(), revision: z.number().int().positive() };
const actionSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("assume"), ...transition }),
  z.strictObject({ action: z.literal("release"), ...transition }),
  z.strictObject({ action: z.literal("reply"), ...transition, eventId: z.uuid(), text: z.string().trim().min(1).max(supportReplyLimit) }),
]);
const quickReplyInput = z.strictObject({
  ...transition, shortcut: z.enum(quickReplyKinds), draftLength: z.number().int().min(0).max(supportReplyLimit),
});
const simulatedSchema = z.strictObject({
  conversationId: z.uuid().optional(), eventId: z.uuid(), text, failAlert: z.boolean().optional(),
});

const threadFields = "id,label,state,assignee_id,assignee_label,revision,hot_lead,updated_at";

function loopback(value: string | undefined) {
  const origin = parseSiteOrigin(value);
  return Boolean(origin && ["127.0.0.1", "localhost", "[::1]"].includes(new URL(origin).hostname));
}

export function supportSimulationEnabled() {
  return process.env.SAINTS_SUPPORT_SIMULATION === "1" && process.env.SITE_ENVIRONMENT === "local"
    && loopback(siteOrigin()) && loopback(process.env.NEXT_PUBLIC_SUPABASE_URL)
    && Boolean(process.env.SAINTS_SUPPORT_LOCAL_SERVICE_KEY);
}

type Database = Awaited<ReturnType<typeof organizationAccess>>["client"];

function workerClient() {
  if (!supportSimulationEnabled()) throw new ApiError("not_found");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SAINTS_SUPPORT_LOCAL_SERVICE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, {
      ...init, cache: "no-store", redirect: "error",
      signal: AbortSignal.any([AbortSignal.timeout(7000), ...(init?.signal ? [init.signal] : [])]),
    }) },
  });
}

function databaseFailure(error: {code?: string}) {
  if (error.code === "42501") return new ApiError("forbidden");
  if (error.code === "22023") return new ApiError("invalid");
  if (error.code === "P0002") return new ApiError("not_found");
  if (error.code === "23505" || error.code === "40001") return new ApiError("conflict");
  return new ApiError("unavailable");
}

async function rpc<T>(
  client: Pick<Database, "rpc">, name: string, args: Record<string, unknown>, schema: z.ZodType<T>,
) {
  const {data, error} = await client.rpc(name, args);
  if (error) throw databaseFailure(error);
  return schema.parse(data);
}

function mapEpisode(row: z.infer<typeof episode>): SupportEpisode {
  return {
    id: row.id, reason: row.reason, queuedAt: row.queued_at, claimedAt: row.claimed_at,
    closedAt: row.closed_at, alertStatus: row.alert_status,
  };
}

export async function supportInbox(id: string, selection: unknown): Promise<SupportInbox> {
  const {client, organizationId, userId} = await organizationAccess(id, "read");
  const {page, conversationId} = parse(readSelection, selection);
  const start = page * pageSize;
  const listing = client.from("support_threads").select(threadFields).eq("organization_id", organizationId)
    .order("state", {ascending: false}).order("hot_lead", {ascending: false})
    .order("updated_at", {ascending: false}).order("id").range(start, start + pageSize);
  const target = conversationId ? client.from("support_threads").select(threadFields)
    .eq("organization_id", organizationId).eq("id", conversationId).maybeSingle() : null;
  const [listed, chosen] = await Promise.all([listing, target]);
  if (listed.error || chosen?.error) throw new ApiError("unavailable");
  if (conversationId && !chosen?.data) throw new ApiError("not_found");
  const rows = thread.array().parse(listed.data);
  const listedThreads = rows.slice(0, pageSize);
  const selected = chosen?.data ? thread.parse(chosen.data) : undefined;
  const conversationIds = [...new Set([...listedThreads.map(row => row.id), ...(selected ? [selected.id] : [])])];
  const [latest, history, profile] = await Promise.all([
    conversationIds.length ? rpc(client, "support_latest_handoffs", {
      p_org: organizationId, p_conversation_ids: conversationIds,
    }, episode.array()) : [],
    selected ? client.from("support_messages").select("id,role,body,created_at")
      .eq("organization_id", organizationId).eq("conversation_id", selected.id)
      .order("created_at", {ascending: false}).order("id", {ascending: false}).limit(50) : null,
    selected?.state === "human" && selected.assignee_id === userId && supportSimulationEnabled()
      ? readBusinessProfile(client, organizationId) : null,
  ]);
  if (history?.error) throw new ApiError("unavailable");
  const episodes = new Map(latest.map(row => [row.conversation_id, mapEpisode(row)]));
  const enrich = (row: z.infer<typeof thread>): SupportThread => ({
      id: row.id, label: row.label, state: row.state, assigneeId: row.assignee_id, assigneeName: row.assignee_label,
      revision: row.revision, hotLead: row.hot_lead, updatedAt: row.updated_at, episode: episodes.get(row.id) ?? null,
  });
  const selectedThread = selected && history ? {
    ...enrich(selected),
    quickReplies: profile?.shortcutsAvailable ? {
      pix: Boolean(quickReplyText(profile.profile, "pix")), location: Boolean(quickReplyText(profile.profile, "location")),
      services: Boolean(quickReplyText(profile.profile, "services")), scheduling: Boolean(quickReplyText(profile.profile, "scheduling")),
    } : null,
    messages: message.array().parse(history.data).reverse().map(row => ({
      id: row.id, role: row.role, body: row.body, createdAt: row.created_at,
    })),
  } : null;
  return { threads: listedThreads.map(enrich), selected: selectedThread, hasMore: rows.length > pageSize };
}

export async function supportAlertCount(id: string) {
  const {client, organizationId, userId} = await organizationAccess(id, "read");
  const {count, error} = await client.from("support_handoffs").select("id", {count: "exact", head: true})
    .eq("organization_id", organizationId).eq("alert_recipient_id", userId).eq("alert_status", "delivered")
    .is("claimed_at", null).is("closed_at", null);
  if (error) throw new ApiError("unavailable");
  return count ?? 0;
}

export async function changeSupport(id: string, input: unknown) {
  const {client, organizationId} = await organizationAccess(id, "write");
  const action = parse(actionSchema, input);
  const args = {p_org: organizationId, p_conversation_id: action.conversationId, p_expected_revision: action.revision};
  if (action.action === "reply" && !supportSimulationEnabled()) throw new ApiError("not_found");
  const updated = await rpc(client, `support_${action.action}`, action.action === "reply"
    ? {...args, p_event_id: action.eventId, p_text: action.text} : args, z.boolean());
  if (!updated) throw new ApiError("conflict");
  return { updated };
}

export async function prepareSupportQuickReply(id: string, input: unknown): Promise<QuickReplyResult> {
  if (!supportSimulationEnabled()) throw new ApiError("not_found");
  const {client, organizationId, userId} = await organizationAccess(id, "write");
  const {conversationId, revision, shortcut, draftLength} = parse(quickReplyInput, input);
  const current = await client.from("support_threads").select("state,assignee_id,revision")
    .eq("organization_id", organizationId).eq("id", conversationId).maybeSingle();
  if (current.error) throw databaseFailure(current.error);
  if (!current.data) throw new ApiError("not_found");
  if (current.data.assignee_id !== userId) throw new ApiError("forbidden");
  if (current.data.state !== "human" || current.data.revision !== revision) throw new ApiError("conflict");

  const profile = await readBusinessProfile(client, organizationId);
  if (!profile.shortcutsAvailable) return {status:"unavailable"};
  const suggestion = quickReplyText(profile.profile, shortcut);
  if (!suggestion) return {status:"missing"};
  if (draftLength + (draftLength ? 2 : 0) + suggestion.length > supportReplyLimit) return {status:"too_long"};
  const recorded = await rpc(client, "record_support_quick_reply", {
    p_org: organizationId, p_conversation_id: conversationId, p_expected_revision: revision, p_shortcut: shortcut,
  }, z.boolean());
  if (!recorded) throw new ApiError("conflict");
  return {status:"ready",text:suggestion};
}

export async function simulateSupportMessage(id: string, input: unknown) {
  if (!supportSimulationEnabled()) throw new ApiError("not_found");
  const {organizationId, client, userId} = await organizationAccess(id, "write");
  const membership = await client.from("organization_members").select("role")
    .eq("organization_id", organizationId).eq("user_id", userId).maybeSingle();
  if (membership.error) throw new ApiError("unavailable");
  if (!["owner", "admin"].includes(membership.data?.role)) throw new ApiError("forbidden");
  const inputMessage = parse(simulatedSchema, input);
  const {reason, hot} = classifySupportMessage(inputMessage.text);
  const worker = workerClient();
  const received = await rpc(worker, "support_receive", {
    p_org: organizationId, p_conversation_id: inputMessage.conversationId ?? null, p_event_id: inputMessage.eventId,
    p_text: inputMessage.text, p_reason: reason, p_hot: hot,
  }, receiveResult);
  const conversationId = received.conversation_id;

  async function alert(episodeId: string | null) {
    if (!episodeId) return;
    const args = {p_org: organizationId, p_episode_id: episodeId};
    try {
      if (!await rpc(worker, "support_claim_alert", args, z.boolean())) return;
      // The local transport records delivery to the workspace only.
      await rpc(worker, "support_finish_alert", {...args, p_result: inputMessage.failAlert ? "failed" : "delivered"}, z.boolean());
    } catch {
      console.warn(JSON.stringify({level: "warn", event: "support.alert_unavailable"}));
    }
  }

  await alert(received.episode_id);
  for (let count = 0; count < 3; count++) {
    const turn = await rpc(worker, "support_claim_turn", {
      p_org: organizationId, p_conversation_id: conversationId,
    }, claimedTurn);
    if (!turn) break;
    let answer: string | null = null;
    let outcome: z.infer<typeof reason> | null = null;
    try {
      const analysis = await requestSupportInference(organizationId, turn.body, AbortSignal.timeout(12_000));
      if (analysis.inScope) answer = analysis.answer;
      else outcome = "out_of_scope";
    } catch {
      outcome = "classification_unavailable";
    }
    const finished = await rpc(worker, "support_finish_turn", {
      p_org: organizationId, p_conversation_id: conversationId, p_message_id: turn.message_id,
      p_claim_token: turn.claim_token, p_revision: turn.revision, p_answer: answer, p_reason: outcome,
    }, finishedTurn);
    if (finished.applied) await alert(finished.episode_id);
  }
  return { conversationId };
}
