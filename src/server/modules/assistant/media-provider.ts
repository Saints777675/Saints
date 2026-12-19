import "server-only";
import { z } from "@/lib/validation.mjs";
import { ApiError, parse } from "@/server/core/api";
import { minuteLimit } from "@/server/core/rate-limit";
import { listOrganizations, organizationAccess } from "@/server/modules/organizations/access";
import {
  AI_MEDIA_LIMIT_IMAGES_30D,
  AI_MEDIA_LIMIT_VIDEOS_30D,
  aiMediaGenerateSchema,
  aiMediaPatchSchema,
  canUseAiTool,
  type AiMediaAspectRatio,
  type AiMediaAsset,
  type AiMediaKind,
  type AiMediaProviderMode,
  type AiMediaQuota,
  type AiWorkspaceRole,
} from "@/features/assistant/ai-operations-contract";

const limitMediaRead = minuteLimit(120);
const limitMediaWrite = minuteLimit(20);

const MEDIA_WINDOW_DAYS = 30;
const SIMULATED_NOTICE =
  "Modo demonstração (simulado) — configure a chave do provedor de mídia no servidor para geração real";

type DataClient = Awaited<ReturnType<typeof organizationAccess>>["client"];

const assetColumns =
  "id,organization_id,actor_id,kind,prompt,title,aspect_ratio,provider_mode,provider_label,mime_type,data_uri,poster_uri,notice,saved_to_library,created_at";

type RawMediaAssetRow = AiMediaAsset;

function mediaProviderConfig() {
  const provider = process.env.SAINTS_AI_MEDIA_PROVIDER?.trim().toLowerCase();
  const explicitKey = process.env.SAINTS_AI_MEDIA_API_KEY?.trim();
  const geminiKey = provider === "gemini" ? process.env.GEMINI_API_KEY?.trim() : "";
  const apiKey = explicitKey || geminiKey || "";
  const strict = process.env.SAINTS_AI_MEDIA_MODE?.trim().toLowerCase() === "strict";
  const imageModel = process.env.SAINTS_AI_IMAGE_MODEL?.trim() || "imagen-3.0-generate-002";
  return {
    configured: Boolean(apiKey && provider === "gemini"),
    provider: provider || "simulated",
    apiKey,
    strict,
    imageModel,
  };
}

export function mediaProviderStatus(): {
  mode: AiMediaProviderMode | "strict_unconfigured";
  configured: boolean;
  notice: string;
} {
  const cfg = mediaProviderConfig();
  if (cfg.configured) {
    return {
      mode: "live",
      configured: true,
      notice: "Provedor de mídia configurado no servidor.",
    };
  }
  if (cfg.strict) {
    return {
      mode: "strict_unconfigured",
      configured: false,
      notice: "Modo estrito ativo sem chave de provedor de mídia configurada no servidor.",
    };
  }
  return {
    mode: "simulated",
    configured: false,
    notice: SIMULATED_NOTICE,
  };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function dimensionsForRatio(ratio: AiMediaAspectRatio): { width: number; height: number } {
  switch (ratio) {
    case "4:5":
      return { width: 800, height: 1000 };
    case "9:16":
      return { width: 720, height: 1280 };
    case "16:9":
      return { width: 1280, height: 720 };
    case "1:1":
    default:
      return { width: 960, height: 960 };
  }
}

function wrapLines(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word.slice(0, maxChars);
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  if (words.length > 0 && lines.length === maxLines && text.trim().length > lines.join(" ").length) {
    lines[maxLines - 1] = lines[maxLines - 1].slice(0, Math.max(4, maxChars - 1)) + "…";
  }
  return lines;
}

function buildSimulatedImageSvg(params: {
  prompt: string;
  title: string;
  organizationName: string;
  aspectRatio: AiMediaAspectRatio;
}): string {
  const { width, height } = dimensionsForRatio(params.aspectRatio);
  const titleLines = wrapLines(params.title || params.prompt, 28, 2);
  const promptLines = wrapLines(params.prompt, 44, 3);
  const orgSafe = escapeXml(params.organizationName.slice(0, 48));
  const badgeY = Math.round(height * 0.12);
  const titleY = Math.round(height * 0.44);
  const promptY = Math.round(height * 0.62);
  const footerY = Math.round(height * 0.89);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <defs>
    <radialGradient id="saintsGlow" cx="72%" cy="22%" r="65%">
      <stop offset="0%" stop-color="#e5e7eb" stop-opacity="0.28"/>
      <stop offset="48%" stop-color="#9ca3af" stop-opacity="0.09"/>
      <stop offset="100%" stop-color="#050608" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="saintsBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0a0c10"/>
      <stop offset="55%" stop-color="#11151d"/>
      <stop offset="100%" stop-color="#050608"/>
    </linearGradient>
    <linearGradient id="saintsAccent" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.9"/>
      <stop offset="50%" stop-color="#d4d4d8" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#71717a" stop-opacity="0.1"/>
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#saintsBg)"/>
  <rect width="${width}" height="${height}" fill="url(#saintsGlow)"/>
  <rect x="44" y="44" width="${width - 88}" height="${height - 88}" rx="28" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="1.5"/>
  <circle cx="${Math.round(width * 0.78)}" cy="${Math.round(height * 0.28)}" r="${Math.round(Math.min(width, height) * 0.22)}" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="1.5"/>
  <circle cx="${Math.round(width * 0.78)}" cy="${Math.round(height * 0.28)}" r="${Math.round(Math.min(width, height) * 0.14)}" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="1"/>
  <rect x="76" y="${badgeY}" width="320" height="36" rx="18" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.18)"/>
  <text x="96" y="${badgeY + 23}" fill="#e4e4e7" font-family="Inter,system-ui,sans-serif" font-size="14" font-weight="600" letter-spacing="1.2">SAINTS IA · PRÉVIA SIMULADA (${escapeXml(params.aspectRatio)})</text>
  <text x="76" y="${badgeY + 74}" fill="#a1a1aa" font-family="Inter,system-ui,sans-serif" font-size="18" font-weight="500">${orgSafe}</text>
  <rect x="76" y="${titleY - 46}" width="110" height="3" rx="1.5" fill="url(#saintsAccent)"/>
  ${titleLines
    .map(
      (line, idx) =>
        `<text x="76" y="${titleY + idx * 54}" fill="#fafafa" font-family="Inter,system-ui,sans-serif" font-size="42" font-weight="700">${escapeXml(line)}</text>`,
    )
    .join("\n  ")}
  ${promptLines
    .map(
      (line, idx) =>
        `<text x="76" y="${promptY + idx * 32}" fill="#d4d4d8" font-family="Inter,system-ui,sans-serif" font-size="21">${escapeXml(line)}</text>`,
    )
    .join("\n  ")}
  <line x1="76" y1="${footerY - 34}" x2="${width - 76}" y2="${footerY - 34}" stroke="rgba(255,255,255,0.12)"/>
  <text x="76" y="${footerY}" fill="#a1a1aa" font-family="Inter,system-ui,sans-serif" font-size="16">Modo demonstração (simulado) · Configure provedor real no servidor</text>
</svg>`;

  return `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`;
}

function buildSimulatedVideoSvg(params: {
  prompt: string;
  title: string;
  organizationName: string;
  aspectRatio: AiMediaAspectRatio;
}): { dataUri: string; posterUri: string } {
  const posterUri = buildSimulatedImageSvg(params);
  const { width, height } = dimensionsForRatio(params.aspectRatio);
  const titleLines = wrapLines(params.title || params.prompt, 26, 2);
  const promptLines = wrapLines(params.prompt, 44, 2);
  const orgSafe = escapeXml(params.organizationName.slice(0, 48));
  const cx = Math.round(width * 0.5);
  const cy = Math.round(height * 0.34);

  const animatedSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <defs>
    <linearGradient id="vidBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#07090d"/>
      <stop offset="50%" stop-color="#141923"/>
      <stop offset="100%" stop-color="#050608"/>
    </linearGradient>
    <linearGradient id="vidBeam" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="50%" stop-color="#f4f4f5" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#vidBg)"/>
  <rect x="-240" y="0" width="240" height="${height}" fill="url(#vidBeam)">
    <animate attributeName="x" from="-240" to="${width + 240}" dur="4.2s" repeatCount="indefinite"/>
  </rect>
  <rect x="44" y="44" width="${width - 88}" height="${height - 88}" rx="28" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="1.5"/>
  <rect x="76" y="78" width="350" height="36" rx="18" fill="rgba(255,255,255,0.09)" stroke="rgba(255,255,255,0.2)"/>
  <text x="96" y="101" fill="#f4f4f5" font-family="Inter,system-ui,sans-serif" font-size="14" font-weight="600" letter-spacing="1.2">SAINTS IA · VÍDEO SIMULADO (${escapeXml(params.aspectRatio)})</text>
  <circle cx="${cx}" cy="${cy}" r="58" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.45)" stroke-width="2">
    <animate attributeName="r" values="56;64;56" dur="2.6s" repeatCount="indefinite"/>
  </circle>
  <polygon points="${cx - 14},${cy - 20} ${cx - 14},${cy + 20} ${cx + 22},${cy}" fill="#fafafa"/>
  <text x="76" y="${Math.round(height * 0.56)}" fill="#a1a1aa" font-family="Inter,system-ui,sans-serif" font-size="18">${orgSafe} · Storyboard animado (8s)</text>
  ${titleLines
    .map(
      (line, idx) =>
        `<text x="76" y="${Math.round(height * 0.64) + idx * 48}" fill="#fafafa" font-family="Inter,system-ui,sans-serif" font-size="38" font-weight="700">${escapeXml(line)}</text>`,
    )
    .join("\n  ")}
  ${promptLines
    .map(
      (line, idx) =>
        `<text x="76" y="${Math.round(height * 0.78) + idx * 28}" fill="#d4d4d8" font-family="Inter,system-ui,sans-serif" font-size="19">${escapeXml(line)}</text>`,
    )
    .join("\n  ")}
  <rect x="76" y="${height - 104}" width="${width - 152}" height="6" rx="3" fill="rgba(255,255,255,0.12)"/>
  <rect x="76" y="${height - 104}" width="120" height="6" rx="3" fill="#fafafa">
    <animate attributeName="width" from="40" to="${width - 152}" dur="6s" repeatCount="indefinite"/>
  </rect>
  <text x="76" y="${height - 68}" fill="#a1a1aa" font-family="Inter,system-ui,sans-serif" font-size="15">Modo demonstração (simulado) · Configure provedor real no servidor</text>
</svg>`;

  return {
    dataUri: `data:image/svg+xml;base64,${Buffer.from(animatedSvg, "utf8").toString("base64")}`,
    posterUri,
  };
}

async function generateLiveMedia(params: {
  kind: AiMediaKind;
  prompt: string;
  aspectRatio: AiMediaAspectRatio;
}): Promise<{ mimeType: string; dataUri: string; posterUri: string | null; providerLabel: string }> {
  const cfg = mediaProviderConfig();
  if (!cfg.configured) {
    throw new ApiError("media_provider_unconfigured");
  }
  if (params.kind === "video") {
    // Video live synthesis requires dedicated async job provider; fail cleanly if not supported by configured endpoint.
    throw new ApiError("media_provider_unconfigured");
  }
  const url = new URL(
    `/v1beta/models/${encodeURIComponent(cfg.imageModel)}:predict`,
    "https://generativelanguage.googleapis.com",
  );
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": cfg.apiKey,
      },
      body: JSON.stringify({
        instances: [{ prompt: params.prompt }],
        parameters: { sampleCount: 1, aspectRatio: params.aspectRatio },
      }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(35_000),
    });
  } catch {
    throw new ApiError("unavailable");
  }
  if (!response.ok) {
    if (response.status === 429) throw new ApiError("rate_limited");
    throw new ApiError("unavailable");
  }
  const json = (await response.json().catch(() => null)) as {
    predictions?: Array<{ bytesBase64Encoded?: string; mimeType?: string }>;
  } | null;
  const first = json?.predictions?.[0];
  if (!first?.bytesBase64Encoded) {
    throw new ApiError("unavailable");
  }
  const mimeType = first.mimeType && /^image\/[a-z0-9.+-]+$/i.test(first.mimeType) ? first.mimeType : "image/png";
  const dataUri = `data:${mimeType};base64,${first.bytesBase64Encoded}`;
  if (dataUri.length > 250_000) {
    throw new ApiError("too_large");
  }
  return {
    mimeType,
    dataUri,
    posterUri: null,
    providerLabel: "Provedor de mídia configurado",
  };
}

function verifiedMedia<T>({ data, error }: { data: T; error: { code?: string } | null }): T {
  if (!error) return data;
  if (error.code === "42501") throw new ApiError("forbidden");
  if (error.code === "P0002" || error.code === "23503") throw new ApiError("not_found");
  if (error.code && ["23514", "22P02", "23502"].includes(error.code)) throw new ApiError("invalid");
  throw new ApiError("unavailable");
}

async function resolveOrgRole(org: string, mode: "read" | "write"): Promise<{
  client: DataClient;
  organizationId: string;
  userId: string;
  role: AiWorkspaceRole;
  organizationName: string;
}> {
  const access = await organizationAccess(org, mode, true);
  const spaces = await listOrganizations();
  const space = spaces.find(entry => entry.id === access.organizationId);
  if (!space) throw new ApiError("not_found");
  return {
    client: access.client,
    organizationId: access.organizationId,
    userId: access.userId,
    role: space.role,
    organizationName: space.name,
  };
}

export async function readMediaQuota(client: DataClient, organizationId: string): Promise<AiMediaQuota> {
  const since = new Date(Date.now() - MEDIA_WINDOW_DAYS * 86_400_000).toISOString();
  const res = await client
    .from("organization_ai_media_assets")
    .select("kind,created_at")
    .eq("organization_id", organizationId)
    .gte("created_at", since)
    .limit(500)
    .overrideTypes<Array<{ kind: AiMediaKind; created_at: string }>, { merge: false }>();

  const rows =
    res.error && ["42P01", "PGRST205"].includes(res.error.code ?? "")
      ? []
      : (verifiedMedia(res) ?? []);

  let imagesUsed = 0;
  let videosUsed = 0;
  for (const row of rows) {
    if (row.kind === "image") imagesUsed += 1;
    if (row.kind === "video") videosUsed += 1;
  }

  const status = mediaProviderStatus();
  return {
    windowDays: MEDIA_WINDOW_DAYS,
    imagesUsed,
    imagesLimit: AI_MEDIA_LIMIT_IMAGES_30D,
    videosUsed,
    videosLimit: AI_MEDIA_LIMIT_VIDEOS_30D,
    providerMode: status.mode,
    providerConfigured: status.configured,
  };
}

export async function readOrgMediaLibrary(
  org: string,
  options?: { savedOnly?: boolean; limit?: number },
): Promise<{ assets: AiMediaAsset[]; quota: AiMediaQuota }> {
  const { client, organizationId, userId } = await resolveOrgRole(org, "read");
  limitMediaRead(userId);

  let query = client
    .from("organization_ai_media_assets")
    .select(assetColumns)
    .eq("organization_id", organizationId);
  if (options?.savedOnly) {
    query = query.eq("saved_to_library", true);
  }
  const [assetsRes, quota] = await Promise.all([
    query
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(Math.min(Math.max(options?.limit ?? 30, 1), 60))
      .overrideTypes<RawMediaAssetRow[], { merge: false }>(),
    readMediaQuota(client, organizationId),
  ]);

  const assets =
    assetsRes.error && ["42P01", "PGRST205"].includes(assetsRes.error.code ?? "")
      ? []
      : (verifiedMedia(assetsRes) ?? []);

  return { assets, quota };
}

export async function generateOrgMedia(
  org: string,
  rawInput: unknown,
): Promise<{ asset: AiMediaAsset; quota: AiMediaQuota }> {
  const command = parse(aiMediaGenerateSchema, rawInput);
  const { client, organizationId, userId, role, organizationName } = await resolveOrgRole(org, "write");
  const toolName = command.kind === "image" ? "generate_image" : "generate_video";
  if (!canUseAiTool(role, toolName)) {
    throw new ApiError("forbidden");
  }
  limitMediaWrite(userId);

  const quotaBefore = await readMediaQuota(client, organizationId);
  if (command.kind === "image" && quotaBefore.imagesUsed >= quotaBefore.imagesLimit) {
    throw new ApiError("media_quota_exceeded");
  }
  if (command.kind === "video" && quotaBefore.videosUsed >= quotaBefore.videosLimit) {
    throw new ApiError("media_quota_exceeded");
  }

  const cfg = mediaProviderConfig();
  const title =
    command.title?.trim() ||
    (command.kind === "image" ? "Arte gerada pela Saints IA" : "Vídeo gerado pela Saints IA");

  let providerMode: AiMediaProviderMode = "simulated";
  let providerLabel = "Modo demonstração Saints";
  let mimeType = "image/svg+xml";
  let dataUri = "";
  let posterUri: string | null = null;
  let notice = SIMULATED_NOTICE;

  if (cfg.configured && command.kind === "image") {
    const live = await generateLiveMedia({
      kind: command.kind,
      prompt: command.prompt,
      aspectRatio: command.aspect_ratio,
    });
    providerMode = "live";
    providerLabel = live.providerLabel;
    mimeType = live.mimeType;
    dataUri = live.dataUri;
    posterUri = live.posterUri;
    notice = "Mídia gerada pelo provedor configurado no servidor.";
  } else if (command.require_provider || cfg.strict) {
    throw new ApiError("media_provider_unconfigured");
  } else if (command.kind === "image") {
    dataUri = buildSimulatedImageSvg({
      prompt: command.prompt,
      title,
      organizationName,
      aspectRatio: command.aspect_ratio,
    });
  } else {
    const simulatedVideo = buildSimulatedVideoSvg({
      prompt: command.prompt,
      title,
      organizationName,
      aspectRatio: command.aspect_ratio,
    });
    dataUri = simulatedVideo.dataUri;
    posterUri = simulatedVideo.posterUri;
  }

  const inserted = verifiedMedia(
    await client
      .from("organization_ai_media_assets")
      .insert({
        organization_id: organizationId,
        actor_id: userId,
        kind: command.kind,
        prompt: command.prompt,
        title,
        aspect_ratio: command.aspect_ratio,
        provider_mode: providerMode,
        provider_label: providerLabel,
        mime_type: mimeType,
        data_uri: dataUri,
        poster_uri: posterUri,
        notice,
        saved_to_library: false,
      })
      .select(assetColumns)
      .single()
      .overrideTypes<RawMediaAssetRow, { merge: false }>(),
  );
  if (!inserted) throw new ApiError("unavailable");

  await client
    .from("organization_ai_tool_audits")
    .insert({
      organization_id: organizationId,
      actor_id: userId,
      actor_role: role,
      action_kind: "media",
      tool_name: toolName,
      status: "executed",
      summary: `${command.kind === "image" ? "Imagem" : "Vídeo"} (${command.aspect_ratio}) gerado em modo ${providerMode === "live" ? "real" : "simulado"}.`,
      payload: {
        asset_id: inserted.id,
        kind: command.kind,
        aspect_ratio: command.aspect_ratio,
        provider_mode: providerMode,
      },
      result_summary: inserted.title,
      owner_only: false,
    })
    .then(() => undefined, () => undefined);

  const quotaAfter: AiMediaQuota = {
    ...quotaBefore,
    imagesUsed: quotaBefore.imagesUsed + (command.kind === "image" ? 1 : 0),
    videosUsed: quotaBefore.videosUsed + (command.kind === "video" ? 1 : 0),
  };

  return { asset: inserted, quota: quotaAfter };
}

export async function patchOrgMediaAsset(
  org: string,
  rawAssetId: string,
  rawInput: unknown,
): Promise<{ asset: AiMediaAsset }> {
  const assetId = parse(z.uuid(), rawAssetId);
  const patch = parse(aiMediaPatchSchema, rawInput);
  const { client, organizationId, userId, role } = await resolveOrgRole(org, "write");
  if (!canUseAiTool(role, "generate_image")) {
    throw new ApiError("forbidden");
  }
  limitMediaWrite(userId);

  const updates: Record<string, unknown> = {
    saved_to_library: patch.saved_to_library,
  };
  if (patch.title !== undefined) {
    updates.title = patch.title;
  }

  const updated = verifiedMedia(
    await client
      .from("organization_ai_media_assets")
      .update(updates)
      .eq("organization_id", organizationId)
      .eq("id", assetId)
      .select(assetColumns)
      .maybeSingle()
      .overrideTypes<RawMediaAssetRow | null, { merge: false }>(),
  );

  if (!updated) throw new ApiError("not_found");
  return { asset: updated };
}
