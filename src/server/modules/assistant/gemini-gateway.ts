import "server-only";
import { z } from "zod";
import { siteOrigin } from "@/config/site";
import { loadIdentity } from "@/lib/auth";
import { ApiError, checkOrigin, parse, readJson, respond } from "@/server/core/api";
import { listFollowUps } from "@/server/modules/crm/opportunities";
import { followUpGroup } from "@/features/crm/follow-ups";
import type { organizationAccess } from "@/server/modules/organizations/access";
import { currentWorkspace } from "@/server/modules/organizations/experience";

function configuration() {
  const site = siteOrigin();
  const secret = process.env.SAINTS_AI_GATEWAY_SECRET;
  const backend = process.env.SAINTS_AI_BACKEND_URL;
  const stage = process.env.SITE_ENVIRONMENT;
  const preview = stage === "preview" && process.env.SAINTS_AI_PUBLIC_PREVIEW === "1";
  if ((stage !== "local" && !preview) || !site || !secret || secret.length < 32 || !backend) return;
  try {
    const siteUrl = new URL(site);
    const origin = new URL(backend);
    if ((preview ? siteUrl.protocol !== "https:" : !["127.0.0.1", "localhost", "[::1]"].includes(siteUrl.hostname))
      || origin.protocol !== "http:" || origin.hostname !== "127.0.0.1" || origin.pathname !== "/"
      || origin.username || origin.password || origin.search || origin.hash) return;
    const selected = process.env.SAINTS_AI_TRANSPORT;
    const transport = selected === "json" ? "json" : preview || selected === "poll" ? "poll" : "stream";
    return { origin: origin.origin, site, secret, transport } as const;
  } catch {
    return;
  }
}

export const geminiTransport = () => configuration()?.transport;

function gatewayHeaders(config: NonNullable<ReturnType<typeof configuration>>, token: string) {
  return new Headers({
    Authorization: "Bearer " + token,
    "X-Saints-AI-Gateway": config.secret,
    "X-Saints-Frontend-Origin": config.site,
  });
}

export async function requestCrmBuilder(access: Awaited<ReturnType<typeof organizationAccess>>, description: string): Promise<unknown> {
  const config = configuration();
  if (!config) return;
  const { data: { session } } = await access.client.auth.getSession();
  if (!session || session.user.id !== access.userId) throw new ApiError("unauthenticated");
  const headers = gatewayHeaders(config, session.access_token);
  headers.set("Content-Type", "application/json");
  const response = await fetch(new URL("/api/v1/ai/crm-builder", config.origin), {
    method: "POST",
    headers,
    body: JSON.stringify({ description, request_id: crypto.randomUUID(), acknowledge_privacy: true }),
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(65000),
  });
  if (!response.ok) return;
  const { data } = await response.json();
  return data;
}

const simulatorInput = z.strictObject({ message: z.string().trim().min(1).max(1000) });
const simulatorResponse = z.object({ data: z.object({ answer: z.string().trim().min(1).max(2000) }) });
const supportInference = z.object({
  data: z.discriminatedUnion("in_scope", [
    z.object({ in_scope: z.literal(true), answer: z.string().trim().min(1).max(2000) }),
    z.object({ in_scope: z.literal(false), answer: z.literal("") }),
  ]),
});

export async function requestSupportInference(organizationId: string, message: string, signal: AbortSignal) {
  const config = configuration();
  if (!config || process.env.SAINTS_SUPPORT_SIMULATION !== "1" || process.env.SITE_ENVIRONMENT !== "local") {
    throw new ApiError("unavailable");
  }
  const identity = await loadIdentity();
  if (!identity) throw new ApiError("unauthenticated");
  const { data: { session } } = await identity.client.auth.getSession();
  if (!session || session.user.id !== identity.user.id) throw new ApiError("unauthenticated");
  const headers = gatewayHeaders(config, session.access_token);
  headers.set("Content-Type", "application/json");
  const response = await fetch(new URL("/api/v1/ai/support", config.origin), {
    method: "POST", headers, body: JSON.stringify({ organization_id: organizationId, message }),
    cache: "no-store", redirect: "error", signal: AbortSignal.any([signal, AbortSignal.timeout(40_000)]),
  });
  if (!response.ok) throw new ApiError("unavailable");
  const result = supportInference.safeParse(await response.json());
  if (!result.success) throw new ApiError("unavailable");
  return { inScope: result.data.data.in_scope, answer: result.data.data.answer };
}

export function requestAiSimulator(request: Request, id: string) {
  return respond(async () => {
    checkOrigin(request);
    const organizationId = parse(z.uuid(), id);
    const workspace = await currentWorkspace(organizationId);
    if (workspace?.role !== "owner" && workspace?.role !== "admin") throw new ApiError("forbidden");
    const identity = await loadIdentity();
    if (!identity) throw new ApiError("unauthenticated");
    const { message } = parse(simulatorInput, await readJson(request, 4608));
    const config = configuration();
    if (!config) throw new ApiError("unavailable");
    const { data: { session } } = await identity.client.auth.getSession();
    if (!session || session.user.id !== identity.user.id) throw new ApiError("unauthenticated");
    const headers = gatewayHeaders(config, session.access_token);
    headers.set("Content-Type", "application/json");
    const response = await fetch(new URL("/api/v1/ai/simulator", config.origin), {
      method: "POST",
      headers,
      body: JSON.stringify({ organization_id: organizationId, message }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(65000)]),
    });
    if (!response.ok) {
      if (response.status === 400 || response.status === 422) throw new ApiError("invalid");
      if (response.status === 401) throw new ApiError("unauthenticated");
      if (response.status === 403) throw new ApiError("forbidden");
      if (response.status === 404) throw new ApiError("not_found");
      if (response.status === 429) throw new ApiError("rate_limited");
      throw new ApiError("unavailable");
    }
    const result = simulatorResponse.safeParse(await response.json());
    if (!result.success) throw new ApiError("unavailable");
    request.signal.throwIfAborted();
    const { error } = await identity.client.rpc("record_ai_simulator_use", { p_organization_id: organizationId })
      .abortSignal(AbortSignal.any([request.signal, AbortSignal.timeout(3000)]));
    if (error && error.code !== "PGRST202" && error.code !== "42883") {
      console.warn(JSON.stringify({ level: "warn", event: "ai_simulator.telemetry_unavailable" }));
    }
    return result.data.data;
  });
}

const chatInput = z.strictObject({
  message: z.string().trim().min(1).max(8000),
  request_id: z.uuid(),
  conversation_id: z.uuid().nullable().optional(),
  temporary: z.boolean().default(false),
  mode: z.enum(["assistant","focus","strategist","creator","analyst","executive"]).optional(),
  effort: z.enum(["auto","fast","balanced","advanced"]).optional(),
  include_agenda: z.boolean().default(false),
  acknowledge_privacy: z.literal(true),
});

function allowed(resource: string[], method: string) {
  if (resource[0] === "ai") {
    const rest = resource.slice(1).join("/");
    if (resource[1] === "chat" && resource[2] === "progressive" && resource.length === 4) {
      return z.uuid().safeParse(resource[3]).success && ["GET", "DELETE"].includes(method);
    }
    return rest === "usage" && method === "GET"
      || rest === "preferences" && ["GET", "PATCH"].includes(method)
      || rest === "profile" && ["GET", "PATCH"].includes(method)
      || rest === "memory" && ["GET", "POST"].includes(method)
      || resource[1] === "memory" && resource.length === 3 && z.uuid().safeParse(resource[2]).success
        && ["PATCH", "DELETE"].includes(method)
      || ["chat", "chat/stream", "chat/progressive"].includes(rest) && method === "POST";
  }
  if (resource[0] !== "conversations") return false;
  if (resource.length === 1) return ["GET", "POST"].includes(method);
  if (!z.uuid().safeParse(resource[1]).success) return false;
  return resource.length === 2 && ["GET", "PATCH", "DELETE"].includes(method)
    || resource.length === 3 && (resource[2] === "messages" && method === "GET"
      || resource[2] === "feedback" && method === "POST");
}

async function agendaTotals() {
  const { items } = await listFollowUps();
  const counts = { overdue: 0, today: 0, upcoming: 0, unscheduled: 0 };
  for (const item of items) {
    const group = followUpGroup(item.next_contact, item.today);
    if (group === "late") counts.overdue++;
    if (group === "today") counts.today++;
    if (group === "upcoming") counts.upcoming++;
    if (group === "missing") counts.unscheduled++;
  }
  return counts;
}

export async function forwardGemini(request: Request, resource: string[]) {
  try {
    const config = configuration();
    if (!config || !allowed(resource, request.method)) throw new ApiError("not_found");
    if (config.transport !== "stream" && resource.join("/") === "ai/chat/stream") throw new ApiError("not_found");
    if (request.method !== "GET") checkOrigin(request);
    const identity = await loadIdentity();
    if (!identity) throw new ApiError("unauthenticated");
    const { data: { session } } = await identity.client.auth.getSession();
    if (!session || session.user.id !== identity.user.id) throw new ApiError("unauthenticated");
    const upstream = new URL("/api/v1/" + resource.join("/"), config.origin);
    const page = new URL(request.url).searchParams.get("page");
    if (page !== null) upstream.searchParams.set("page", parse(z.string().regex(/^([1-9][0-9]?|100)$/), page));
    const search = new URL(request.url).searchParams.get("q");
    if (request.method === "GET" && resource.length === 1 && resource[0] === "conversations") {
      if (search !== null) upstream.searchParams.set("q", parse(z.string().trim().max(80), search));
      const archived = new URL(request.url).searchParams.get("archived");
      if (archived !== null) upstream.searchParams.set("archived", parse(z.enum(["true", "false"]), archived));
    }
    let body: unknown;
    if (request.method === "POST" || request.method === "PATCH") {
      body = await readJson(request, 35000);
      if (resource[0] === "ai" && resource[1] === "chat") {
        const { include_agenda, ...question } = parse(chatInput, body);
        body = { ...question, ...(include_agenda ? { agenda: await agendaTotals() } : {}) };
      }
    }
    const headers = gatewayHeaders(config, session.access_token);
    if (body !== undefined) headers.set("Content-Type", "application/json");
    const response = await fetch(upstream, {
      method: request.method, headers, body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store", redirect: "error", signal: AbortSignal.any([request.signal, AbortSignal.timeout(65000)]),
    });
    const outgoing = new Headers({ "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" });
    for (const header of ["content-type", "x-request-id", "x-accel-buffering"] as const) {
      const value = response.headers.get(header);
      if (value) outgoing.set(header, value);
    }
    return new Response(response.body, { status: response.status, headers: outgoing });
  } catch (error) {
    return respond(async () => { throw error; });
  }
}
