import type { QuoteLine } from "@/features/commercial/studio-quote-contract";

export const OPEN_STUDIO_USER_ID = "00000000-0000-4000-8000-000000000101";
export const OPEN_STUDIO_ORG_ID = "00000000-0000-4000-8000-000000000201";
export const OPEN_STUDIO_EMAIL = "estudiolivre@saints.local";
export const OPEN_STUDIO_DISPLAY_NAME = "Eduardo Silva";
export const OPEN_STUDIO_NAME = "Studio Prime Detailing";

export const OPEN_STUDIO_IDS = {
  boxes: {
    box1: "10000000-0000-4000-8000-000000000001",
    box2: "10000000-0000-4000-8000-000000000002",
    box3: "10000000-0000-4000-8000-000000000003",
  },
  services: {
    polimento: "20000000-0000-4000-8000-000000000001",
    ppf: "20000000-0000-4000-8000-000000000002",
    lavagem: "20000000-0000-4000-8000-000000000003",
    higienizacao: "20000000-0000-4000-8000-000000000004",
    manutencao: "20000000-0000-4000-8000-000000000005",
  },
  contacts: {
    rafael: "30000000-0000-4000-8000-000000000001",
    camila: "30000000-0000-4000-8000-000000000002",
    bruno: "30000000-0000-4000-8000-000000000003",
    mariana: "30000000-0000-4000-8000-000000000004",
  },
  vehicles: {
    bmw: "40000000-0000-4000-8000-000000000001",
    porsche: "40000000-0000-4000-8000-000000000002",
    jeep: "40000000-0000-4000-8000-000000000003",
    audi: "40000000-0000-4000-8000-000000000004",
  },
  quotes: {
    rafael: "50000000-0000-4000-8000-000000000001",
    camila: "50000000-0000-4000-8000-000000000002",
    mariana: "50000000-0000-4000-8000-000000000003",
    bruno: "50000000-0000-4000-8000-000000000004",
  },
  reservations: {
    bmw: "60000000-0000-4000-8000-000000000001",
    porsche: "60000000-0000-4000-8000-000000000002",
    jeep: "60000000-0000-4000-8000-000000000003",
    audi: "60000000-0000-4000-8000-000000000004",
    block: "60000000-0000-4000-8000-000000000005",
  },
  reservationEvents: {
    e1: "61000000-0000-4000-8000-000000000001",
    e2: "61000000-0000-4000-8000-000000000002",
  },
  attendances: {
    bmw: "70000000-0000-4000-8000-000000000001",
    jeep: "70000000-0000-4000-8000-000000000002",
    prev: "70000000-0000-4000-8000-000000000003",
  },
  returns: {
    rafael: "80000000-0000-4000-8000-000000000001",
    mariana: "80000000-0000-4000-8000-000000000002",
  },
} as const;

export const activeSlotStatuses = new Set(["pending_confirmation", "confirmed", "blocked"]);
export type AnyRow = Record<string, unknown>;

export type ServiceRow = {
  id: string; organization_id: string; name: string; duration_value: number;
  duration_unit: "hours" | "days"; base_price_cents: number;
  is_package: boolean; package_items: string;
  price_hatch_cents: number | null; price_sedan_cents: number | null;
  price_suv_cents: number | null; price_picape_cents: number | null;
  active: boolean; revision: number;
};

export type BoxRow = {
  id: string; organization_id: string; name: string; description: string;
  display_order: number; active: boolean; revision: number;
};

export type ContactRow = {
  id: string; organization_id: string; name: string; email: string; phone: string;
  company_id: string | null; customer_at: string | null; archived_at: string | null;
  favorite: boolean; notes: string;
};

export type AssetRow = {
  id: string; organization_id: string; contact_id: string; kind: "vehicle";
  identifier: string; brand: string; model: string; color: string; year: number | null;
  notes: string; last_service_name: string | null; last_service_at: string | null; next_maintenance_on: string | null;
};

export type QuoteDocRow = {
  id: string; organization_id: string; kind: "quote"; title: string; contact_id: string;
  created_at: string; current_version: number; version: number; approved_version: number | null;
  quote_asset_id: string; quote_expires_at: string; quote_sent_at: string | null;
  quote_decided_at: string | null; quote_decision?: "approved" | "declined";
  quote_details: { studio: string; vehicle: { brand: string; model: string; plate: string }; lines: QuoteLine[] };
  snapshot: { title: string; client_name: string; amount_cents: number; expires_on: string };
};

export type ReservationRow = {
  id: string; organization_id: string; resource_id: string; kind: "reservation" | "block";
  status: "pending_confirmation" | "confirmed" | "in_progress" | "blocked" | "no_show" | "completed" | "cancelled" | "rescheduled";
  starts_at: string; ends_at: string; contact_id: string | null; asset_id: string | null;
  service_id: string | null; quote_document_id: string | null; service_description: string;
  operational_notes: string; block_reason: string; rescheduled_from_id: string | null;
  revision: number; created_by: string; created_at: string; updated_at: string;
};

export type ReservationEventRow = {
  id: string; organization_id: string; reservation_id: string; action: string; actor_id: string;
  previous_status: string | null; next_status: string; previous_resource_id: string | null;
  next_resource_id: string | null; previous_starts_at: string | null; previous_ends_at: string | null;
  next_starts_at: string | null; next_ends_at: string | null; note: string; created_at: string;
};

export type AttendanceRow = {
  id: string; organization_id: string; reservation_id: string; resource_id: string;
  contact_id: string; asset_id: string; service_id: string; service_name: string;
  service_description: string; stage: "arrived" | "in_progress" | "ready" | "delivered";
  arrived_at: string; started_at: string | null; ready_at: string | null; delivered_at: string | null;
  next_maintenance_on: string | null; skip_maintenance_reason: string;
  pre_existing_damage_notes: string; promo_consent: boolean; promo_consent_at: string | null;
  revision: number; created_by: string; created_at: string; updated_at: string;
};

export type AttendancePhotoRow = {
  id: string; organization_id: string; attendance_id: string;
  phase: "entrada" | "entrega"; storage_path: string; file_name: string;
  mime_type: "image/jpeg" | "image/png" | "image/webp"; size_bytes: number;
  created_by: string | null; created_at: string;
};

export type SignedPhotoTokenEntry = {
  orgId: string; attendanceId: string; photoId: string; storagePath: string; expiresAt: number;
};

export type MaintenanceReturnRow = {
  id: string; organization_id: string; attendance_id: string; contact_id: string;
  asset_id: string; service_id: string; service_name: string; due_on: string;
  status: "pending" | "contacted" | "completed"; contacted_at: string | null; completed_at: string | null;
  generated_reservation: boolean; generated_reservation_id: string | null; notes: string;
  revision: number; created_at: string; updated_at: string;
};

export type OpenStudioStore = {
  workspace: {
    owner_id: string; name: string; display_name: string;
    segment: "estetica_automotiva"; objective: string;
  };
  businessProfile: {
    organization_id: string; business_name: string; services: string; hours: string;
    location: string; whatsapp_number: string; whatsapp_message: string;
    google_review_url: string; pix_key?: string; capture_revision: number;
  };
  services: Map<string, ServiceRow>;
  boxes: Map<string, BoxRow>;
  contacts: Map<string, ContactRow>;
  assets: Map<string, AssetRow>;
  quotes: Map<string, QuoteDocRow>;
  quoteLinks: Map<string, { id: string; version: number }>;
  quoteRequests: Map<string, string>;
  reservations: Map<string, ReservationRow>;
  reservationEvents: Map<string, ReservationEventRow>;
  attendances: Map<string, AttendanceRow>;
  attendancePhotos: Map<string, AttendancePhotoRow>;
  attendancePhotoBlobs: Map<string, { bytes: Uint8Array; mimeType: string }>;
  signedPhotoTokens: Map<string, SignedPhotoTokenEntry>;
  returns: Map<string, MaintenanceReturnRow>;
  activities: Map<string, AnyRow>;
  invitations: Map<string, { id: string; organization: string; email: string; expires_at: string }>;
  aiToolAudits: Map<string, AnyRow>;
  aiMediaAssets: Map<string, AnyRow>;
};

export type RestContext = {
  request: Request; method: string; pathname: string; searchParams: URLSearchParams; store: OpenStudioStore;
};

export function saoPauloTodayYmd() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  return ["year", "month", "day"].map(key => parts.find(part => part.type === key)?.value ?? "01").join("-");
}

export function addDaysYmd(ymd: string, days: number) {
  const date = new Date(`${ymd}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function matchesFilter(filter: string | null, value: unknown): boolean {
  if (!filter) return true;
  if (filter === "is.null") return value === null || value === undefined;
  if (filter === "not.is.null") return value !== null && value !== undefined;
  if (filter.startsWith("eq.")) return String(value ?? "") === filter.slice(3);
  if (filter.startsWith("neq.")) return String(value ?? "") !== filter.slice(4);
  if (filter.startsWith("in.(") && filter.endsWith(")")) {
    const items = filter.slice(4, -1).split(",").map(item => item.replace(/^"|"$/g, ""));
    return items.includes(String(value ?? ""));
  }
  if (filter.startsWith("ilike.")) {
    const pattern = filter.slice(6).replace(/^\*|\*$/g, "").replace(/^%|%$/g, "").toLowerCase();
    return String(value ?? "").toLowerCase().includes(pattern);
  }
  const cmp = (op: string, len: number) => {
    const target = filter.slice(len);
    const valStr = String(value ?? "");
    const a = Date.parse(valStr);
    const b = Date.parse(target);
    const bothFinite = Number.isFinite(a) && Number.isFinite(b);
    if (op === "gte") return bothFinite ? a >= b : valStr >= target;
    if (op === "gt") return bothFinite ? a > b : valStr > target;
    if (op === "lte") return bothFinite ? a <= b : valStr <= target;
    return bothFinite ? a < b : valStr < target;
  };
  if (filter.startsWith("gte.")) return cmp("gte", 4);
  if (filter.startsWith("gt.")) return cmp("gt", 3);
  if (filter.startsWith("lte.")) return cmp("lte", 4);
  if (filter.startsWith("lt.")) return cmp("lt", 3);
  return true;
}

export function jsonResponse(status: number, body?: unknown, extraHeaders: Record<string, string> = {}) {
  const headers = new Headers({ "Content-Type": "application/json", ...extraHeaders });
  if (status === 204 || body === undefined) return new Response(null, { status, headers });
  return new Response(JSON.stringify(body), { status, headers });
}

export function postgrestRows(request: Request, method: string, searchParams: URLSearchParams, rows: AnyRow[], status = 200) {
  const accept = request.headers.get("accept") ?? "";
  const prefer = request.headers.get("prefer") ?? "";
  const rangeHeader = request.headers.get("range");
  let start = Number(searchParams.get("offset") ?? 0);
  let end = searchParams.has("limit") ? start + Number(searchParams.get("limit")) - 1 : rows.length - 1;
  if (rangeHeader) {
    const match = rangeHeader.match(/^(\d+)-(\d+)$/);
    if (match) {
      start = Number(match[1]);
      end = Number(match[2]);
    }
  }
  const sliced = rows.slice(start, end >= start ? end + 1 : start);
  const contentRange = sliced.length > 0 ? `${start}-${start + sliced.length - 1}/${rows.length}` : `*/${rows.length}`;
  const extraHeaders: Record<string, string> = prefer.includes("count=exact") || rangeHeader ? { "Content-Range": contentRange } : {};
  if (method === "HEAD") return new Response(null, { status: 200, headers: extraHeaders });
  if (accept.includes("application/vnd.pgrst.object+json")) {
    if (sliced.length === 0) {
      return jsonResponse(406, { code: "PGRST116", details: "The result contains 0 rows", message: "JSON object requested, multiple (or no) rows returned" }, extraHeaders);
    }
    return jsonResponse(status, sliced[0], extraHeaders);
  }
  return jsonResponse(status, sliced, extraHeaders);
}

export async function readBody(request: Request): Promise<AnyRow> {
  const text = await request.text();
  if (!text) return {};
  try {
    return JSON.parse(text) as AnyRow;
  } catch {
    return {};
  }
}

const storeGlobalKey = "__saintsOpenStudioStoreV1__";
let storeInitializer: (() => OpenStudioStore) | null = null;

export function setStoreInitializer(initializer: () => OpenStudioStore): void {
  storeInitializer = initializer;
}

export function getStore(): OpenStudioStore {
  if (!storeInitializer) {
    throw new Error("Open Studio store initializer is not registered. Import via runtime.ts.");
  }
  const g = globalThis as Record<string, unknown>;
  if (!g[storeGlobalKey]) g[storeGlobalKey] = storeInitializer();
  return g[storeGlobalKey] as OpenStudioStore;
}

export function resetOpenStudioStore(): void {
  if (!storeInitializer) {
    throw new Error("Open Studio store initializer is not registered. Import via runtime.ts.");
  }
  const g = globalThis as Record<string, unknown>;
  g[storeGlobalKey] = storeInitializer();
}
