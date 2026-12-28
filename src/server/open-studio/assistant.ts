import { randomUUID } from "node:crypto";
import {
  type AnyRow,
  OPEN_STUDIO_ORG_ID,
  OPEN_STUDIO_USER_ID,
  type OpenStudioStore,
  type RestContext,
  jsonResponse,
  matchesFilter,
  postgrestRows,
  readBody,
} from "./store";

const EMPTY_READONLY_TABLES = new Set([
  "/rest/v1/ai_projects",
  "/rest/v1/ai_conversations",
  "/rest/v1/commercial_companies",
  "/rest/v1/commercial_views",
  "/rest/v1/commercial_document_templates",
  "/rest/v1/commercial_document_versions",
  "/rest/v1/commercial_documents",
  "/rest/v1/crm_configurations",
  "/rest/v1/crm_opportunities",
  "/rest/v1/crm_offers",
  "/rest/v1/crm_follow_up_events",
  "/rest/v1/workspace_notifications",
  "/rest/v1/workspace_preferences",
  "/rest/v1/connection_channel_states",
  "/rest/v1/capture_pages",
]);

export async function handleAssistantRest(ctx: RestContext): Promise<Response | null> {
  const { request, method, pathname, searchParams, store } = ctx;

  if (pathname === "/rest/v1/organization_ai_tool_audits") {
    if (method === "GET" || method === "HEAD") {
      const orgFilter = searchParams.get("organization_id");
      const idFilter = searchParams.get("id");
      const statusFilter = searchParams.get("status");
      const rows = [...store.aiToolAudits.values()]
        .filter(row =>
          matchesFilter(orgFilter, row.organization_id) &&
          matchesFilter(idFilter, row.id) &&
          matchesFilter(statusFilter, row.status),
        )
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
      return postgrestRows(request, method, searchParams, rows);
    }
    if (method === "POST") {
      const body = await readBody(request);
      const row: AnyRow = {
        id: randomUUID(),
        organization_id: OPEN_STUDIO_ORG_ID,
        actor_id: body.actor_id ?? OPEN_STUDIO_USER_ID,
        actor_role: body.actor_role ?? "owner",
        action_kind: body.action_kind ?? "read",
        tool_name: body.tool_name ?? "unknown",
        status: body.status ?? "executed",
        summary: body.summary ?? "",
        payload: body.payload ?? {},
        before_snapshot: body.before_snapshot ?? null,
        after_snapshot: body.after_snapshot ?? null,
        result_summary: body.result_summary ?? null,
        owner_only: Boolean(body.owner_only),
        confirmed_by: null,
        expires_at: body.expires_at ?? null,
        decided_at: null,
        created_at: new Date().toISOString(),
      };
      store.aiToolAudits.set(String(row.id), row);
      return postgrestRows(request, method, searchParams, [row], 201);
    }
    if (method === "PATCH") {
      const id = searchParams.get("id")?.slice(3) ?? "";
      const target = store.aiToolAudits.get(id);
      if (!target || target.status !== "pending_confirmation") {
        return postgrestRows(request, method, searchParams, []);
      }
      const changes = await readBody(request);
      const updated = { ...target, ...changes };
      store.aiToolAudits.set(id, updated);
      return postgrestRows(request, method, searchParams, [updated]);
    }
    return null;
  }

  if (pathname === "/rest/v1/organization_ai_media_assets") {
    if (method === "GET" || method === "HEAD") {
      const orgFilter = searchParams.get("organization_id");
      const idFilter = searchParams.get("id");
      const savedFilter = searchParams.get("saved_to_library");
      const createdFilter = searchParams.get("created_at");
      const rows = [...store.aiMediaAssets.values()]
        .filter(row =>
          matchesFilter(orgFilter, row.organization_id) &&
          matchesFilter(idFilter, row.id) &&
          matchesFilter(savedFilter, row.saved_to_library) &&
          matchesFilter(createdFilter, row.created_at),
        )
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
      return postgrestRows(request, method, searchParams, rows);
    }
    if (method === "POST") {
      const body = await readBody(request);
      const row: AnyRow = {
        id: randomUUID(),
        organization_id: OPEN_STUDIO_ORG_ID,
        actor_id: body.actor_id ?? OPEN_STUDIO_USER_ID,
        kind: body.kind ?? "image",
        prompt: body.prompt ?? "",
        title: body.title ?? "",
        aspect_ratio: body.aspect_ratio ?? "1:1",
        provider_mode: body.provider_mode ?? "simulated",
        provider_label: body.provider_label ?? "",
        mime_type: body.mime_type ?? "image/svg+xml",
        data_uri: body.data_uri ?? "",
        poster_uri: body.poster_uri ?? null,
        notice: body.notice ?? "",
        saved_to_library: Boolean(body.saved_to_library),
        created_at: new Date().toISOString(),
      };
      store.aiMediaAssets.set(String(row.id), row);
      return postgrestRows(request, method, searchParams, [row], 201);
    }
    if (method === "PATCH") {
      const id = searchParams.get("id")?.slice(3) ?? "";
      const target = store.aiMediaAssets.get(id);
      if (!target) return postgrestRows(request, method, searchParams, []);
      const changes = await readBody(request);
      const updated = { ...target, ...changes };
      store.aiMediaAssets.set(id, updated);
      return postgrestRows(request, method, searchParams, [updated]);
    }
    return null;
  }

  if (EMPTY_READONLY_TABLES.has(pathname) && (method === "GET" || method === "HEAD")) {
    return postgrestRows(request, method, searchParams, []);
  }

  return null;
}

export function handleAssistantRpc(rpcName: string, _body: AnyRow, _store: OpenStudioStore): Response | null {
  void _body;
  void _store;
  if (rpcName === "workspace_search") {
    return jsonResponse(200, []);
  }
  return null;
}
