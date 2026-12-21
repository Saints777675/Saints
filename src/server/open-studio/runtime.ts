
import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import type { QuoteLine, StudioQuoteInput } from "@/features/commercial/studio-quote-contract";

export const OPEN_STUDIO_USER_ID = "00000000-0000-4000-8000-000000000101";
export const OPEN_STUDIO_ORG_ID = "00000000-0000-4000-8000-000000000201";
const OPEN_STUDIO_EMAIL = "estudiolivre@saints.local";
const OPEN_STUDIO_DISPLAY_NAME = "Eduardo Silva";
const OPEN_STUDIO_NAME = "Studio Prime Detailing";

type AnyRow = Record<string, unknown>;

type ServiceRow = {
  id: string;
  organization_id: string;
  name: string;
  duration_value: number;
  duration_unit: "hours" | "days";
  base_price_cents: number;
  active: boolean;
  revision: number;
};

type BoxRow = {
  id: string;
  organization_id: string;
  name: string;
  description: string;
  display_order: number;
  active: boolean;
  revision: number;
};

type ContactRow = {
  id: string;
  organization_id: string;
  name: string;
  email: string;
  phone: string;
  company_id: string | null;
  customer_at: string | null;
  archived_at: string | null;
  favorite: boolean;
  notes: string;
};

type AssetRow = {
  id: string;
  organization_id: string;
  contact_id: string;
  kind: "vehicle";
  identifier: string;
  brand: string;
  model: string;
  color: string;
  year: number | null;
  notes: string;
  last_service_name: string | null;
  last_service_at: string | null;
  next_maintenance_on: string | null;
};

type QuoteDocRow = {
  id: string;
  organization_id: string;
  kind: "quote";
  title: string;
  contact_id: string;
  created_at: string;
  current_version: number;
  version: number;
  approved_version: number | null;
  quote_asset_id: string;
  quote_expires_at: string;
  quote_sent_at: string | null;
  quote_decided_at: string | null;
  quote_decision?: "approved" | "declined";
  quote_details: {
    studio: string;
    vehicle: { brand: string; model: string; plate: string };
    lines: QuoteLine[];
  };
  snapshot: {
    title: string;
    client_name: string;
    amount_cents: number;
    expires_on: string;
  };
};

type ReservationRow = {
  id: string;
  organization_id: string;
  resource_id: string;
  kind: "reservation" | "block";
  status: "pending_confirmation" | "confirmed" | "blocked" | "no_show" | "completed" | "cancelled" | "rescheduled";
  starts_at: string;
  ends_at: string;
  contact_id: string | null;
  asset_id: string | null;
  service_id: string | null;
  quote_document_id: string | null;
  service_description: string;
  operational_notes: string;
  block_reason: string;
  rescheduled_from_id: string | null;
  revision: number;
  created_by: string;
  created_at: string;
  updated_at: string;
};

type ReservationEventRow = {
  id: string;
  organization_id: string;
  reservation_id: string;
  action: string;
  actor_id: string;
  previous_status: string | null;
  next_status: string;
  previous_resource_id: string | null;
  next_resource_id: string | null;
  previous_starts_at: string | null;
  previous_ends_at: string | null;
  next_starts_at: string | null;
  next_ends_at: string | null;
  note: string;
  created_at: string;
};

type AttendanceRow = {
  id: string;
  organization_id: string;
  reservation_id: string;
  resource_id: string;
  contact_id: string;
  asset_id: string;
  service_id: string;
  service_name: string;
  service_description: string;
  stage: "arrived" | "in_progress" | "ready" | "delivered";
  arrived_at: string;
  started_at: string | null;
  ready_at: string | null;
  delivered_at: string | null;
  next_maintenance_on: string | null;
  skip_maintenance_reason: string;
  revision: number;
  created_by: string;
  created_at: string;
  updated_at: string;
};

type MaintenanceReturnRow = {
  id: string;
  organization_id: string;
  attendance_id: string;
  contact_id: string;
  asset_id: string;
  service_id: string;
  service_name: string;
  due_on: string;
  status: "pending" | "contacted" | "completed";
  contacted_at: string | null;
  completed_at: string | null;
  generated_reservation: boolean;
  generated_reservation_id: string | null;
  notes: string;
  revision: number;
  created_at: string;
  updated_at: string;
};

type OpenStudioStore = {
  workspace: {
    owner_id: string;
    name: string;
    display_name: string;
    segment: "estetica_automotiva";
    objective: string;
  };
  businessProfile: {
    organization_id: string;
    business_name: string;
    services: string;
    hours: string;
    location: string;
    whatsapp_number: string;
    whatsapp_message: string;
    google_review_url: string;
    capture_revision: number;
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
  returns: Map<string, MaintenanceReturnRow>;
  activities: Map<string, AnyRow>;
  invitations: Map<string, { id: string; organization: string; email: string; expires_at: string }>;
  aiToolAudits: Map<string, AnyRow>;
  aiMediaAssets: Map<string, AnyRow>;
};

const activeSlotStatuses = new Set(["pending_confirmation", "confirmed", "blocked"]);

function saoPauloTodayYmd() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  return ["year", "month", "day"].map(key => parts.find(part => part.type === key)?.value ?? "01").join("-");
}

function addDaysYmd(ymd: string, days: number) {
  const date = new Date(`${ymd}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function quoteHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function quoteStatus(quote: QuoteDocRow) {
  return quote.quote_decision ?? (Date.parse(quote.quote_expires_at) <= Date.now() ? "expired" : quote.quote_sent_at ? "sent" : "draft");
}

function createInitialStore(): OpenStudioStore {
  const today = saoPauloTodayYmd();
  const tomorrow = addDaysYmd(today, 1);
  const in7Days = addDaysYmd(today, 7);
  const in14Days = addDaysYmd(today, 14);
  const in30Days = addDaysYmd(today, 30);
  const twoDaysAgo = new Date(Date.now() - 2 * 86_400_000).toISOString();
  const yesterdayIso = new Date(Date.now() - 86_400_000).toISOString();
  const morningIso = new Date(`${today}T08:30:00-03:00`).toISOString();

  const box1Id = "10000000-0000-4000-8000-000000000001";
  const box2Id = "10000000-0000-4000-8000-000000000002";
  const box3Id = "10000000-0000-4000-8000-000000000003";

  const srvPolimento = "20000000-0000-4000-8000-000000000001";
  const srvPpf = "20000000-0000-4000-8000-000000000002";
  const srvLavagem = "20000000-0000-4000-8000-000000000003";
  const srvHigienizacao = "20000000-0000-4000-8000-000000000004";
  const srvManutencao = "20000000-0000-4000-8000-000000000005";

  const cRafael = "30000000-0000-4000-8000-000000000001";
  const cCamila = "30000000-0000-4000-8000-000000000002";
  const cBruno = "30000000-0000-4000-8000-000000000003";
  const cMariana = "30000000-0000-4000-8000-000000000004";

  const vBmw = "40000000-0000-4000-8000-000000000001";
  const vPorsche = "40000000-0000-4000-8000-000000000002";
  const vJeep = "40000000-0000-4000-8000-000000000003";
  const vAudi = "40000000-0000-4000-8000-000000000004";

  const qRafael = "50000000-0000-4000-8000-000000000001";
  const qCamila = "50000000-0000-4000-8000-000000000002";
  const qMariana = "50000000-0000-4000-8000-000000000003";
  const qBruno = "50000000-0000-4000-8000-000000000004";

  const resBmw = "60000000-0000-4000-8000-000000000001";
  const resPorsche = "60000000-0000-4000-8000-000000000002";
  const resJeep = "60000000-0000-4000-8000-000000000003";
  const resAudi = "60000000-0000-4000-8000-000000000004";
  const resBlock = "60000000-0000-4000-8000-000000000005";

  const attBmw = "70000000-0000-4000-8000-000000000001";
  const attJeep = "70000000-0000-4000-8000-000000000002";
  const attPrev = "70000000-0000-4000-8000-000000000003";

  const retRafael = "80000000-0000-4000-8000-000000000001";
  const retMariana = "80000000-0000-4000-8000-000000000002";

  const boxes = new Map<string, BoxRow>([
    [box1Id, { id: box1Id, organization_id: OPEN_STUDIO_ORG_ID, name: "Box 1 · Polimento", description: "Correção de pintura e vitrificação cerâmica", display_order: 1, active: true, revision: 1 }],
    [box2Id, { id: box2Id, organization_id: OPEN_STUDIO_ORG_ID, name: "Box 2 · PPF", description: "Aplicação de película protetora de pintura", display_order: 2, active: true, revision: 1 }],
    [box3Id, { id: box3Id, organization_id: OPEN_STUDIO_ORG_ID, name: "Box 3 · Lavagem", description: "Lavagem detalhada e higienização interna", display_order: 3, active: true, revision: 1 }],
  ]);

  const services = new Map<string, ServiceRow>([
    [srvPolimento, { id: srvPolimento, organization_id: OPEN_STUDIO_ORG_ID, name: "Polimento Técnico + Vitrificação 9H", duration_value: 4, duration_unit: "hours", base_price_cents: 185000, active: true, revision: 1 }],
    [srvPpf, { id: srvPpf, organization_id: OPEN_STUDIO_ORG_ID, name: "PPF Frontal Completo", duration_value: 2, duration_unit: "days", base_price_cents: 540000, active: true, revision: 1 }],
    [srvLavagem, { id: srvLavagem, organization_id: OPEN_STUDIO_ORG_ID, name: "Lavagem Detalhada", duration_value: 2, duration_unit: "hours", base_price_cents: 28000, active: true, revision: 1 }],
    [srvHigienizacao, { id: srvHigienizacao, organization_id: OPEN_STUDIO_ORG_ID, name: "Higienização Interna + Selante", duration_value: 2, duration_unit: "hours", base_price_cents: 45000, active: true, revision: 1 }],
    [srvManutencao, { id: srvManutencao, organization_id: OPEN_STUDIO_ORG_ID, name: "Manutenção de Vitrificação", duration_value: 3, duration_unit: "hours", base_price_cents: 62000, active: true, revision: 1 }],
  ]);

  const contacts = new Map<string, ContactRow>([
    [cRafael, { id: cRafael, organization_id: OPEN_STUDIO_ORG_ID, name: "Rafael Mendes", email: "rafael.mendes@exemplo.com", phone: "27997995181", company_id: null, customer_at: twoDaysAgo, archived_at: null, favorite: true, notes: "Prefere contato por WhatsApp pela manhã." }],
    [cCamila, { id: cCamila, organization_id: OPEN_STUDIO_ORG_ID, name: "Camila Rocha", email: "camila.rocha@exemplo.com", phone: "27998123456", company_id: null, customer_at: twoDaysAgo, archived_at: null, favorite: true, notes: "Veículo com PPF frontal programado para 2 dias." }],
    [cBruno, { id: cBruno, organization_id: OPEN_STUDIO_ORG_ID, name: "Bruno Almeida", email: "bruno.almeida@exemplo.com", phone: "27999441122", company_id: null, customer_at: yesterdayIso, archived_at: null, favorite: false, notes: "" }],
    [cMariana, { id: cMariana, organization_id: OPEN_STUDIO_ORG_ID, name: "Mariana Costa", email: "mariana.costa@exemplo.com", phone: "27999778899", company_id: null, customer_at: yesterdayIso, archived_at: null, favorite: false, notes: "" }],
  ]);

  const assets = new Map<string, AssetRow>([
    [vBmw, { id: vBmw, organization_id: OPEN_STUDIO_ORG_ID, contact_id: cRafael, kind: "vehicle", identifier: "ABC4D21", brand: "BMW", model: "320i", color: "Preto Safira", year: 2023, notes: "Verniz sensível, usar boina de refino macia.", last_service_name: "Lavagem Detalhada", last_service_at: twoDaysAgo, next_maintenance_on: in7Days }],
    [vPorsche, { id: vPorsche, organization_id: OPEN_STUDIO_ORG_ID, contact_id: cCamila, kind: "vehicle", identifier: "XYZ9K88", brand: "Porsche", model: "Macan", color: "Cinza Giz", year: 2024, notes: "Capô, para-choque, para-lamas e retrovisores.", last_service_name: null, last_service_at: null, next_maintenance_on: null }],
    [vJeep, { id: vJeep, organization_id: OPEN_STUDIO_ORG_ID, contact_id: cBruno, kind: "vehicle", identifier: "MNO7P33", brand: "Jeep", model: "Compass", color: "Branco Polar", year: 2022, notes: "Bancos em couro claro.", last_service_name: "Lavagem Detalhada", last_service_at: yesterdayIso, next_maintenance_on: null }],
    [vAudi, { id: vAudi, organization_id: OPEN_STUDIO_ORG_ID, contact_id: cMariana, kind: "vehicle", identifier: "JKL2M10", brand: "Audi", model: "Q3", color: "Prata Florete", year: 2023, notes: "", last_service_name: "Polimento Técnico + Vitrificação 9H", last_service_at: twoDaysAgo, next_maintenance_on: in14Days }],
  ]);

  const quotes = new Map<string, QuoteDocRow>([
    [qRafael, {
      id: qRafael,
      organization_id: OPEN_STUDIO_ORG_ID,
      kind: "quote",
      title: "Polimento Técnico + Vitrificação 9H · BMW 320i",
      contact_id: cRafael,
      created_at: twoDaysAgo,
      current_version: 1,
      version: 1,
      approved_version: 1,
      quote_asset_id: vBmw,
      quote_expires_at: new Date(`${in14Days}T23:59:59Z`).toISOString(),
      quote_sent_at: twoDaysAgo,
      quote_decided_at: yesterdayIso,
      quote_decision: "approved",
      quote_details: {
        studio: OPEN_STUDIO_NAME,
        vehicle: { brand: "BMW", model: "320i", plate: "ABC4D21" },
        lines: [{ service: srvPolimento, name: "Polimento Técnico + Vitrificação 9H", description: "", quantity: 1, unit_cents: 185000 }],
      },
      snapshot: { title: "Polimento Técnico + Vitrificação 9H · BMW 320i", client_name: "Rafael Mendes", amount_cents: 185000, expires_on: in14Days },
    }],
    [qCamila, {
      id: qCamila,
      organization_id: OPEN_STUDIO_ORG_ID,
      kind: "quote",
      title: "PPF Frontal Completo · Porsche Macan",
      contact_id: cCamila,
      created_at: twoDaysAgo,
      current_version: 1,
      version: 1,
      approved_version: 1,
      quote_asset_id: vPorsche,
      quote_expires_at: new Date(`${in30Days}T23:59:59Z`).toISOString(),
      quote_sent_at: twoDaysAgo,
      quote_decided_at: yesterdayIso,
      quote_decision: "approved",
      quote_details: {
        studio: OPEN_STUDIO_NAME,
        vehicle: { brand: "Porsche", model: "Macan", plate: "XYZ9K88" },
        lines: [{ service: srvPpf, name: "PPF Frontal Completo", description: "", quantity: 1, unit_cents: 540000 }],
      },
      snapshot: { title: "PPF Frontal Completo · Porsche Macan", client_name: "Camila Rocha", amount_cents: 540000, expires_on: in30Days },
    }],
    [qMariana, {
      id: qMariana,
      organization_id: OPEN_STUDIO_ORG_ID,
      kind: "quote",
      title: "Higienização Interna + Selante · Audi Q3",
      contact_id: cMariana,
      created_at: yesterdayIso,
      current_version: 1,
      version: 1,
      approved_version: null,
      quote_asset_id: vAudi,
      quote_expires_at: new Date(`${in14Days}T23:59:59Z`).toISOString(),
      quote_sent_at: yesterdayIso,
      quote_decided_at: null,
      quote_details: {
        studio: OPEN_STUDIO_NAME,
        vehicle: { brand: "Audi", model: "Q3", plate: "JKL2M10" },
        lines: [{ service: srvHigienizacao, name: "Higienização Interna + Selante", description: "", quantity: 1, unit_cents: 45000 }],
      },
      snapshot: { title: "Higienização Interna + Selante · Audi Q3", client_name: "Mariana Costa", amount_cents: 45000, expires_on: in14Days },
    }],
    [qBruno, {
      id: qBruno,
      organization_id: OPEN_STUDIO_ORG_ID,
      kind: "quote",
      title: "Manutenção de Vitrificação · Jeep Compass",
      contact_id: cBruno,
      created_at: morningIso,
      current_version: 1,
      version: 1,
      approved_version: null,
      quote_asset_id: vJeep,
      quote_expires_at: new Date(`${in14Days}T23:59:59Z`).toISOString(),
      quote_sent_at: null,
      quote_decided_at: null,
      quote_details: {
        studio: OPEN_STUDIO_NAME,
        vehicle: { brand: "Jeep", model: "Compass", plate: "MNO7P33" },
        lines: [{ service: srvManutencao, name: "Manutenção de Vitrificação", description: "", quantity: 1, unit_cents: 62000 }],
      },
      snapshot: { title: "Manutenção de Vitrificação · Jeep Compass", client_name: "Bruno Almeida", amount_cents: 62000, expires_on: in14Days },
    }],
  ]);

  const reservations = new Map<string, ReservationRow>([
    [resBmw, {
      id: resBmw,
      organization_id: OPEN_STUDIO_ORG_ID,
      resource_id: box1Id,
      kind: "reservation",
      status: "confirmed",
      starts_at: new Date(`${today}T09:00:00-03:00`).toISOString(),
      ends_at: new Date(`${today}T13:00:00-03:00`).toISOString(),
      contact_id: cRafael,
      asset_id: vBmw,
      service_id: srvPolimento,
      quote_document_id: qRafael,
      service_description: "Lavagem descontaminante, corte leve, refino técnico em 2 etapas e aplicação de vitrificador 9H.",
      operational_notes: "Entregar com revisão de brilho sob luz de inspeção.",
      block_reason: "",
      rescheduled_from_id: null,
      revision: 1,
      created_by: OPEN_STUDIO_USER_ID,
      created_at: yesterdayIso,
      updated_at: yesterdayIso,
    }],
    [resPorsche, {
      id: resPorsche,
      organization_id: OPEN_STUDIO_ORG_ID,
      resource_id: box2Id,
      kind: "reservation",
      status: "pending_confirmation",
      starts_at: new Date(`${today}T08:00:00-03:00`).toISOString(),
      ends_at: new Date(`${tomorrow}T18:00:00-03:00`).toISOString(),
      contact_id: cCamila,
      asset_id: vPorsche,
      service_id: srvPpf,
      quote_document_id: qCamila,
      service_description: "Dia 1: preparação e aplicação de PPF no capô e para-choque. Dia 2: para-lamas, retrovisores e acabamento de bordas.",
      operational_notes: "Conferir temperatura do box antes da aplicação.",
      block_reason: "",
      rescheduled_from_id: null,
      revision: 1,
      created_by: OPEN_STUDIO_USER_ID,
      created_at: yesterdayIso,
      updated_at: yesterdayIso,
    }],
    [resJeep, {
      id: resJeep,
      organization_id: OPEN_STUDIO_ORG_ID,
      resource_id: box3Id,
      kind: "reservation",
      status: "confirmed",
      starts_at: new Date(`${today}T10:00:00-03:00`).toISOString(),
      ends_at: new Date(`${today}T12:00:00-03:00`).toISOString(),
      contact_id: cBruno,
      asset_id: vJeep,
      service_id: srvLavagem,
      quote_document_id: null,
      service_description: "Lavagem detalhada com descontaminação de rodas, pincelamento de emblemas e proteção de plásticos.",
      operational_notes: "Cliente busca após o almoço.",
      block_reason: "",
      rescheduled_from_id: null,
      revision: 1,
      created_by: OPEN_STUDIO_USER_ID,
      created_at: yesterdayIso,
      updated_at: yesterdayIso,
    }],
    [resAudi, {
      id: resAudi,
      organization_id: OPEN_STUDIO_ORG_ID,
      resource_id: box3Id,
      kind: "reservation",
      status: "confirmed",
      starts_at: new Date(`${today}T14:00:00-03:00`).toISOString(),
      ends_at: new Date(`${today}T16:00:00-03:00`).toISOString(),
      contact_id: cMariana,
      asset_id: vAudi,
      service_id: srvHigienizacao,
      quote_document_id: null,
      service_description: "Higienização completa de bancos, teto e carpetes com aplicação de selante protetor.",
      operational_notes: "",
      block_reason: "",
      rescheduled_from_id: null,
      revision: 1,
      created_by: OPEN_STUDIO_USER_ID,
      created_at: yesterdayIso,
      updated_at: yesterdayIso,
    }],
    [resBlock, {
      id: resBlock,
      organization_id: OPEN_STUDIO_ORG_ID,
      resource_id: box1Id,
      kind: "block",
      status: "blocked",
      starts_at: new Date(`${today}T14:00:00-03:00`).toISOString(),
      ends_at: new Date(`${today}T17:00:00-03:00`).toISOString(),
      contact_id: null,
      asset_id: null,
      service_id: null,
      quote_document_id: null,
      service_description: "",
      operational_notes: "Troca de barras de LED de inspeção de pintura.",
      block_reason: "Manutenção de iluminação do Box 1",
      rescheduled_from_id: null,
      revision: 1,
      created_by: OPEN_STUDIO_USER_ID,
      created_at: yesterdayIso,
      updated_at: yesterdayIso,
    }],
  ]);

  const reservationEvents = new Map<string, ReservationEventRow>([
    ["61000000-0000-4000-8000-000000000001", {
      id: "61000000-0000-4000-8000-000000000001",
      organization_id: OPEN_STUDIO_ORG_ID,
      reservation_id: resBmw,
      action: "created",
      actor_id: OPEN_STUDIO_USER_ID,
      previous_status: null,
      next_status: "confirmed",
      previous_resource_id: null,
      next_resource_id: box1Id,
      previous_starts_at: null,
      previous_ends_at: null,
      next_starts_at: reservations.get(resBmw)!.starts_at,
      next_ends_at: reservations.get(resBmw)!.ends_at,
      note: "Reserva vinculada ao orçamento aprovado.",
      created_at: yesterdayIso,
    }],
    ["61000000-0000-4000-8000-000000000002", {
      id: "61000000-0000-4000-8000-000000000002",
      organization_id: OPEN_STUDIO_ORG_ID,
      reservation_id: resPorsche,
      action: "created",
      actor_id: OPEN_STUDIO_USER_ID,
      previous_status: null,
      next_status: "pending_confirmation",
      previous_resource_id: null,
      next_resource_id: box2Id,
      previous_starts_at: null,
      previous_ends_at: null,
      next_starts_at: reservations.get(resPorsche)!.starts_at,
      next_ends_at: reservations.get(resPorsche)!.ends_at,
      note: "Aguardando confirmação da recepção.",
      created_at: yesterdayIso,
    }],
  ]);

  const attendances = new Map<string, AttendanceRow>([
    [attBmw, {
      id: attBmw,
      organization_id: OPEN_STUDIO_ORG_ID,
      reservation_id: resBmw,
      resource_id: box1Id,
      contact_id: cRafael,
      asset_id: vBmw,
      service_id: srvPolimento,
      service_name: "Polimento Técnico + Vitrificação 9H",
      service_description: reservations.get(resBmw)!.service_description,
      stage: "in_progress",
      arrived_at: new Date(`${today}T09:05:00-03:00`).toISOString(),
      started_at: new Date(`${today}T09:20:00-03:00`).toISOString(),
      ready_at: null,
      delivered_at: null,
      next_maintenance_on: null,
      skip_maintenance_reason: "",
      revision: 2,
      created_by: OPEN_STUDIO_USER_ID,
      created_at: morningIso,
      updated_at: morningIso,
    }],
    [attJeep, {
      id: attJeep,
      organization_id: OPEN_STUDIO_ORG_ID,
      reservation_id: resJeep,
      resource_id: box3Id,
      contact_id: cBruno,
      asset_id: vJeep,
      service_id: srvLavagem,
      service_name: "Lavagem Detalhada",
      service_description: reservations.get(resJeep)!.service_description,
      stage: "ready",
      arrived_at: new Date(`${today}T10:00:00-03:00`).toISOString(),
      started_at: new Date(`${today}T10:10:00-03:00`).toISOString(),
      ready_at: new Date(`${today}T11:45:00-03:00`).toISOString(),
      delivered_at: null,
      next_maintenance_on: null,
      skip_maintenance_reason: "",
      revision: 3,
      created_by: OPEN_STUDIO_USER_ID,
      created_at: morningIso,
      updated_at: morningIso,
    }],
  ]);

  const returns = new Map<string, MaintenanceReturnRow>([
    [retRafael, {
      id: retRafael,
      organization_id: OPEN_STUDIO_ORG_ID,
      attendance_id: attPrev,
      contact_id: cRafael,
      asset_id: vBmw,
      service_id: srvManutencao,
      service_name: "Manutenção de Vitrificação",
      due_on: in7Days,
      status: "pending",
      contacted_at: null,
      completed_at: null,
      generated_reservation: false,
      generated_reservation_id: null,
      notes: "Revisão periódica de hidrorepelência da vitrificação 9H.",
      revision: 1,
      created_at: yesterdayIso,
      updated_at: yesterdayIso,
    }],
    [retMariana, {
      id: retMariana,
      organization_id: OPEN_STUDIO_ORG_ID,
      attendance_id: attPrev,
      contact_id: cMariana,
      asset_id: vAudi,
      service_id: srvManutencao,
      service_name: "Manutenção de Vitrificação",
      due_on: in14Days,
      status: "pending",
      contacted_at: null,
      completed_at: null,
      generated_reservation: false,
      generated_reservation_id: null,
      notes: "Retorno semestral programado na entrega anterior.",
      revision: 1,
      created_at: yesterdayIso,
      updated_at: yesterdayIso,
    }],
  ]);

  return {
    workspace: {
      owner_id: OPEN_STUDIO_USER_ID,
      name: OPEN_STUDIO_NAME,
      display_name: OPEN_STUDIO_DISPLAY_NAME,
      segment: "estetica_automotiva",
      objective: "Operar orçamentos, agenda por box e rotina diária do estúdio",
    },
    businessProfile: {
      organization_id: OPEN_STUDIO_ORG_ID,
      business_name: OPEN_STUDIO_NAME,
      services: "Polimento técnico, vitrificação cerâmica 9H, PPF e lavagem detalhada",
      hours: "Seg a Sáb · 08:00 às 18:00",
      location: "Av. Central, 1240 · Laranjeiras, Serra - ES",
      whatsapp_number: "27997995181",
      whatsapp_message: "Olá! Quero agendar um serviço no Studio Prime Detailing.",
      google_review_url: "",
      capture_revision: 1,
    },
    services,
    boxes,
    contacts,
    assets,
    quotes,
    quoteLinks: new Map(),
    quoteRequests: new Map(),
    reservations,
    reservationEvents,
    attendances,
    returns,
    activities: new Map(),
    invitations: new Map(),
    aiToolAudits: new Map(),
    aiMediaAssets: new Map(),
  };
}

const storeGlobalKey = "__saintsOpenStudioStoreV1__";
function getStore(): OpenStudioStore {
  const g = globalThis as Record<string, unknown>;
  if (!g[storeGlobalKey]) {
    g[storeGlobalKey] = createInitialStore();
  }
  return g[storeGlobalKey] as OpenStudioStore;
}

export function resetOpenStudioStore() {
  const g = globalThis as Record<string, unknown>;
  g[storeGlobalKey] = createInitialStore();
}

function matchesFilter(filter: string | null, value: unknown): boolean {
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
  if (filter.startsWith("gte.")) {
    const target = filter.slice(4);
    const valStr = String(value ?? "");
    const a = Date.parse(valStr);
    const b = Date.parse(target);
    return Number.isFinite(a) && Number.isFinite(b) ? a >= b : valStr >= target;
  }
  if (filter.startsWith("gt.")) {
    const target = filter.slice(3);
    const valStr = String(value ?? "");
    const a = Date.parse(valStr);
    const b = Date.parse(target);
    return Number.isFinite(a) && Number.isFinite(b) ? a > b : valStr > target;
  }
  if (filter.startsWith("lte.")) {
    const target = filter.slice(4);
    const valStr = String(value ?? "");
    const a = Date.parse(valStr);
    const b = Date.parse(target);
    return Number.isFinite(a) && Number.isFinite(b) ? a <= b : valStr <= target;
  }
  if (filter.startsWith("lt.")) {
    const target = filter.slice(3);
    const valStr = String(value ?? "");
    const a = Date.parse(valStr);
    const b = Date.parse(target);
    return Number.isFinite(a) && Number.isFinite(b) ? a < b : valStr < target;
  }
  return true;
}

function hasSlotOverlap(store: OpenStudioStore, org: string, resourceId: string, startsAt: string, endsAt: string, excludeId: string | null = null) {
  const startMs = Date.parse(startsAt);
  const endMs = Date.parse(endsAt);
  for (const item of store.reservations.values()) {
    if (
      item.organization_id === org &&
      item.resource_id === resourceId &&
      item.id !== excludeId &&
      activeSlotStatuses.has(item.status) &&
      Date.parse(item.starts_at) < endMs &&
      Date.parse(item.ends_at) > startMs
    ) {
      return true;
    }
  }
  return false;
}

function jsonResponse(status: number, body?: unknown, extraHeaders: Record<string, string> = {}) {
  const headers = new Headers({ "Content-Type": "application/json", ...extraHeaders });
  if (status === 204 || body === undefined) return new Response(null, { status, headers });
  return new Response(JSON.stringify(body), { status, headers });
}

function postgrestRows(request: Request, method: string, searchParams: URLSearchParams, rows: AnyRow[], status = 200) {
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
  const contentRange = sliced.length > 0
    ? `${start}-${start + sliced.length - 1}/${rows.length}`
    : `*/${rows.length}`;
  const extraHeaders: Record<string, string> = prefer.includes("count=exact") || rangeHeader
    ? { "Content-Range": contentRange }
    : {};

  if (method === "HEAD") {
    return new Response(null, { status: 200, headers: extraHeaders });
  }
  if (accept.includes("application/vnd.pgrst.object+json")) {
    if (sliced.length === 0) {
      return jsonResponse(406, { code: "PGRST116", details: "The result contains 0 rows", message: "JSON object requested, multiple (or no) rows returned" }, extraHeaders);
    }
    return jsonResponse(status, sliced[0], extraHeaders);
  }
  return jsonResponse(status, sliced, extraHeaders);
}

async function readBody(request: Request): Promise<AnyRow> {
  const text = await request.text();
  if (!text) return {};
  try {
    return JSON.parse(text) as AnyRow;
  } catch {
    return {};
  }
}

export async function openStudioFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const request = new Request(input, init);
  const url = new URL(request.url);
  const { pathname, searchParams } = url;
  const method = request.method.toUpperCase();
  const store = getStore();

  // Auth user endpoint
  if (pathname === "/auth/v1/user") {
    return jsonResponse(200, openStudioUserObject());
  }

  // Personal workspaces
  if (pathname === "/rest/v1/personal_workspaces") {
    if (method === "GET") return postgrestRows(request, method, searchParams, [store.workspace]);
    if (method === "PATCH") {
      const changes = await readBody(request);
      store.workspace = { ...store.workspace, ...changes, owner_id: OPEN_STUDIO_USER_ID };
      return postgrestRows(request, method, searchParams, [{ owner_id: OPEN_STUDIO_USER_ID }]);
    }
    return jsonResponse(201, [store.workspace]);
  }

  // Organization members & organizations
  if (pathname === "/rest/v1/organization_members" && method === "GET") {
    const orgFilter = searchParams.get("organization_id");
    const row = {
      organization_id: OPEN_STUDIO_ORG_ID,
      role: "owner",
      organizations: {
        name: store.businessProfile.business_name || store.workspace.name,
        time_zone: "America/Sao_Paulo",
        plan: "pro",
        segment: "estetica_automotiva",
      },
    };
    const rows = matchesFilter(orgFilter, OPEN_STUDIO_ORG_ID) ? [row] : [];
    return postgrestRows(request, method, searchParams, rows);
  }

  if (pathname === "/rest/v1/organizations" && method === "GET") {
    const idFilter = searchParams.get("id");
    const row = {
      id: OPEN_STUDIO_ORG_ID,
      name: store.businessProfile.business_name || store.workspace.name,
      time_zone: "America/Sao_Paulo",
      plan: "pro",
      segment: "estetica_automotiva",
    };
    return postgrestRows(request, method, searchParams, matchesFilter(idFilter, OPEN_STUDIO_ORG_ID) ? [row] : []);
  }

  // Business profile
  if (pathname === "/rest/v1/organization_business_profiles") {
    const orgFilter = searchParams.get("organization_id");
    const matchesOrg = !orgFilter || matchesFilter(orgFilter, OPEN_STUDIO_ORG_ID);
    if (method === "GET") {
      return postgrestRows(request, method, searchParams, matchesOrg ? [store.businessProfile] : []);
    }
    if (method === "PATCH" || method === "POST") {
      const body = await readBody(request);
      if (!matchesOrg && body.organization_id && body.organization_id !== OPEN_STUDIO_ORG_ID) {
        return jsonResponse(403, { code: "42501" });
      }
      store.businessProfile = {
        ...store.businessProfile,
        ...(typeof body.business_name === "string" ? { business_name: body.business_name } : {}),
        ...(typeof body.services === "string" ? { services: body.services } : {}),
        ...(typeof body.hours === "string" ? { hours: body.hours } : {}),
        ...(typeof body.location === "string" ? { location: body.location } : {}),
        ...(typeof body.whatsapp_number === "string" ? { whatsapp_number: body.whatsapp_number } : {}),
        ...(typeof body.whatsapp_message === "string" ? { whatsapp_message: body.whatsapp_message } : {}),
        ...(typeof body.google_review_url === "string" ? { google_review_url: body.google_review_url } : {}),
        capture_revision: store.businessProfile.capture_revision + 1,
      };
      if (store.businessProfile.business_name) {
        store.workspace.name = store.businessProfile.business_name;
      }
      return postgrestRows(request, method, searchParams, [store.businessProfile], method === "POST" ? 201 : 200);
    }
  }

  // Service catalog & schedulable resources (boxes)
  if (pathname === "/rest/v1/organization_service_catalog" || pathname === "/rest/v1/organization_schedulable_resources") {
    const isServices = pathname.endsWith("organization_service_catalog");
    const map = isServices ? store.services : store.boxes;
    if (method === "GET") {
      const orgFilter = searchParams.get("organization_id");
      const idFilter = searchParams.get("id");
      const activeFilter = searchParams.get("active");
      const rows = [...map.values()].filter(row =>
        matchesFilter(orgFilter, row.organization_id) &&
        matchesFilter(idFilter, row.id) &&
        matchesFilter(activeFilter, row.active),
      );
      const activeFirst = searchParams.get("order")?.startsWith("active.desc");
      rows.sort((a, b) =>
        (activeFirst ? Number(b.active) - Number(a.active) : 0) ||
        (("display_order" in a ? a.display_order : 0) - ("display_order" in b ? b.display_order : 0)) ||
        a.name.localeCompare(b.name),
      );
      return postgrestRows(request, method, searchParams, rows);
    }
    const body = await readBody(request);
    if (method === "POST") {
      const name = String(body.name ?? "").trim();
      if ([...map.values()].some(row => row.name.toLowerCase() === name.toLowerCase())) {
        return jsonResponse(409, { code: "23505" });
      }
      const id = randomUUID();
      if (isServices) {
        store.services.set(id, {
          id,
          organization_id: OPEN_STUDIO_ORG_ID,
          name,
          duration_value: Number(body.duration_value ?? 2),
          duration_unit: body.duration_unit === "days" ? "days" : "hours",
          base_price_cents: Number(body.base_price_cents ?? 0),
          active: body.active !== false,
          revision: 1,
        });
      } else {
        store.boxes.set(id, {
          id,
          organization_id: OPEN_STUDIO_ORG_ID,
          name,
          description: String(body.description ?? ""),
          display_order: Number(body.display_order ?? store.boxes.size + 1),
          active: body.active !== false,
          revision: 1,
        });
      }
      return postgrestRows(request, method, searchParams, [{ id }], 201);
    }
    if (method === "PATCH") {
      const id = searchParams.get("id")?.slice(3) ?? "";
      const revFilter = searchParams.get("revision");
      const prev = map.get(id);
      if (!prev || (revFilter && revFilter !== `eq.${prev.revision}`)) {
        return postgrestRows(request, method, searchParams, []);
      }
      const nextName = typeof body.name === "string" ? body.name.trim() : prev.name;
      if ([...map.values()].some(row => row.id !== id && row.name.toLowerCase() === nextName.toLowerCase())) {
        return jsonResponse(409, { code: "23505" });
      }
      const updated = { ...prev, ...body, name: nextName, id, revision: prev.revision + 1 };
      (map as Map<string, AnyRow>).set(id, updated);
      return postgrestRows(request, method, searchParams, [{ id }]);
    }
  }

  // Contacts
  if (pathname === "/rest/v1/commercial_contacts") {
    const orgFilter = searchParams.get("organization_id");
    const idFilter = searchParams.get("id");
    const archivedFilter = searchParams.get("archived_at");
    const favoriteFilter = searchParams.get("favorite");
    const customerFilter = searchParams.get("customer_at");
    const nameFilter = searchParams.get("name");
    if (method === "GET" || method === "HEAD") {
      const rows = [...store.contacts.values()]
        .filter(row =>
          matchesFilter(orgFilter, row.organization_id) &&
          matchesFilter(idFilter, row.id) &&
          matchesFilter(archivedFilter, row.archived_at) &&
          matchesFilter(favoriteFilter, row.favorite) &&
          matchesFilter(customerFilter, row.customer_at) &&
          matchesFilter(nameFilter, row.name),
        )
        .sort((a, b) => a.name.localeCompare(b.name));
      return postgrestRows(request, method, searchParams, rows);
    }
    if (method === "PATCH") {
      const id = idFilter?.slice(3) ?? "";
      const prev = store.contacts.get(id);
      if (!prev) return postgrestRows(request, method, searchParams, []);
      const changes = await readBody(request);
      const updated = { ...prev, ...changes, id, organization_id: OPEN_STUDIO_ORG_ID } as ContactRow;
      store.contacts.set(id, updated);
      return postgrestRows(request, method, searchParams, [{ id }]);
    }
  }

  // Customer assets (vehicles)
  if (pathname === "/rest/v1/customer_assets") {
    if (method === "GET" || method === "HEAD") {
      const orgFilter = searchParams.get("organization_id");
      const contactFilter = searchParams.get("contact_id");
      const idFilter = searchParams.get("id");
      const rows = [...store.assets.values()]
        .filter(row =>
          matchesFilter(orgFilter, row.organization_id) &&
          matchesFilter(contactFilter, row.contact_id) &&
          matchesFilter(idFilter, row.id),
        )
        .sort((a, b) => a.identifier.localeCompare(b.identifier));
      return postgrestRows(request, method, searchParams, rows);
    }
    if (method === "POST") {
      const body = await readBody(request);
      const identifier = String(body.identifier ?? "").toUpperCase().replace(/[\s-]/g, "");
      if ([...store.assets.values()].some(row => row.identifier === identifier)) {
        return jsonResponse(409, { code: "23505" });
      }
      const id = randomUUID();
      const created: AssetRow = {
        id,
        organization_id: OPEN_STUDIO_ORG_ID,
        contact_id: String(body.contact_id ?? ""),
        kind: "vehicle",
        identifier,
        brand: String(body.brand ?? ""),
        model: String(body.model ?? ""),
        color: String(body.color ?? ""),
        year: typeof body.year === "number" ? body.year : null,
        notes: String(body.notes ?? ""),
        last_service_name: null,
        last_service_at: null,
        next_maintenance_on: null,
      };
      store.assets.set(id, created);
      return postgrestRows(request, method, searchParams, [{ id }], 201);
    }
  }

  // Studio quote listing
  if (pathname === "/rest/v1/studio_quote_listing" && (method === "GET" || method === "HEAD")) {
    const orgFilter = searchParams.get("organization_id");
    const idFilter = searchParams.get("id");
    const contactFilter = searchParams.get("contact_id");
    const statusFilter = searchParams.get("status");
    const rows = [...store.quotes.values()]
      .filter(quote =>
        matchesFilter(orgFilter, quote.organization_id) &&
        matchesFilter(idFilter, quote.id) &&
        matchesFilter(contactFilter, quote.contact_id) &&
        matchesFilter(statusFilter, quoteStatus(quote)),
      )
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map(quote => ({
        ...quote,
        status: quoteStatus(quote),
        client_name: quote.snapshot.client_name,
        expires_on: quote.snapshot.expires_on,
        total_cents: quote.snapshot.amount_cents,
      }));
    return postgrestRows(request, method, searchParams, rows);
  }

  // Reservations & events
  if (pathname === "/rest/v1/organization_resource_reservations" && (method === "GET" || method === "HEAD")) {
    const orgFilter = searchParams.get("organization_id");
    const idFilter = searchParams.get("id");
    const resourceFilter = searchParams.get("resource_id");
    const startsFilters = searchParams.getAll("starts_at");
    const endsFilters = searchParams.getAll("ends_at");
    const rows = [...store.reservations.values()]
      .filter(item =>
        matchesFilter(orgFilter, item.organization_id) &&
        matchesFilter(idFilter, item.id) &&
        matchesFilter(resourceFilter, item.resource_id) &&
        startsFilters.every(f => matchesFilter(f, item.starts_at)) &&
        endsFilters.every(f => matchesFilter(f, item.ends_at)),
      )
      .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at) || a.id.localeCompare(b.id));
    return postgrestRows(request, method, searchParams, rows);
  }

  if (pathname === "/rest/v1/organization_resource_reservation_events" && (method === "GET" || method === "HEAD")) {
    const orgFilter = searchParams.get("organization_id");
    const resFilter = searchParams.get("reservation_id");
    const rows = [...store.reservationEvents.values()]
      .filter(item => matchesFilter(orgFilter, item.organization_id) && matchesFilter(resFilter, item.reservation_id))
      .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
    return postgrestRows(request, method, searchParams, rows);
  }

  // Service attendances
  if (pathname === "/rest/v1/organization_service_attendances" && (method === "GET" || method === "HEAD")) {
    const orgFilter = searchParams.get("organization_id");
    const idFilter = searchParams.get("id");
    const resFilter = searchParams.get("reservation_id");
    const stageFilter = searchParams.get("stage");
    const rows = [...store.attendances.values()]
      .filter(item =>
        matchesFilter(orgFilter, item.organization_id) &&
        matchesFilter(idFilter, item.id) &&
        matchesFilter(resFilter, item.reservation_id) &&
        matchesFilter(stageFilter, item.stage),
      )
      .sort((a, b) => a.arrived_at.localeCompare(b.arrived_at) || a.id.localeCompare(b.id));
    return postgrestRows(request, method, searchParams, rows);
  }

  // Maintenance returns
  if (pathname === "/rest/v1/organization_maintenance_returns" && (method === "GET" || method === "HEAD")) {
    const orgFilter = searchParams.get("organization_id");
    const idFilter = searchParams.get("id");
    const attFilter = searchParams.get("attendance_id");
    const statusFilter = searchParams.get("status");
    const rows = [...store.returns.values()]
      .filter(item =>
        matchesFilter(orgFilter, item.organization_id) &&
        matchesFilter(idFilter, item.id) &&
        matchesFilter(attFilter, item.attendance_id) &&
        matchesFilter(statusFilter, item.status),
      )
      .sort((a, b) => a.due_on.localeCompare(b.due_on) || a.id.localeCompare(b.id));
    return postgrestRows(request, method, searchParams, rows);
  }

  // AI tool audits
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
  }

  // AI media assets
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
  }

  // Commercial activities & empty auxiliary tables
  if (pathname === "/rest/v1/commercial_activities" && method === "GET") {
    const contactFilter = searchParams.get("contact_id");
    const rows = [...store.activities.values()].filter(row => matchesFilter(contactFilter, row.contact_id));
    return postgrestRows(request, method, searchParams, rows);
  }
  if ([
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
  ].includes(pathname) && (method === "GET" || method === "HEAD")) {
    return postgrestRows(request, method, searchParams, []);
  }

  // RPC endpoints
  if (pathname.startsWith("/rest/v1/rpc/") && method === "POST") {
    const rpcName = pathname.slice("/rest/v1/rpc/".length);
    const body = await readBody(request);

    switch (rpcName) {
      case "is_saints_operator":
        return jsonResponse(200, false);

      case "commercial_members":
        return jsonResponse(200, [{ id: OPEN_STUDIO_USER_ID, email: OPEN_STUDIO_EMAIL, role: "owner" }]);

      case "read_studio_team":
        return jsonResponse(200, {
          members: [{ id: OPEN_STUDIO_USER_ID, email: OPEN_STUDIO_EMAIL, role: "owner" }],
          invitations: [...store.invitations.values()],
        });

      case "invite_studio_member": {
        const token = randomBytes(32).toString("hex");
        store.invitations.set(token, {
          id: randomUUID(),
          organization: OPEN_STUDIO_ORG_ID,
          email: String(body.p_email ?? ""),
          expires_at: new Date(Date.now() + 604_800_000).toISOString(),
        });
        return jsonResponse(200, token);
      }

      case "deactivate_studio_member":
        return jsonResponse(200, false);

      case "create_commercial_contact": {
        const id = randomUUID();
        store.contacts.set(id, {
          id,
          organization_id: OPEN_STUDIO_ORG_ID,
          name: String(body.person_name ?? ""),
          email: String(body.address ?? ""),
          phone: String(body.telephone ?? ""),
          company_id: null,
          customer_at: body.as_customer ? new Date().toISOString() : null,
          archived_at: null,
          favorite: false,
          notes: "",
        });
        return jsonResponse(200, id);
      }

      case "record_commercial_activity": {
        const id = randomUUID();
        store.activities.set(id, {
          id,
          organization_id: OPEN_STUDIO_ORG_ID,
          kind: String(body.action ?? "note"),
          detail: String(body.note ?? ""),
          created_at: new Date().toISOString(),
          actor_id: OPEN_STUDIO_USER_ID,
          lead_id: null,
          contact_id: body.resource_kind === "contact" ? String(body.resource ?? "") : null,
          opportunity_id: null,
        });
        return jsonResponse(200, id);
      }

      case "search_vehicle_contacts": {
        const term = String(body.term ?? "");
        const includeArchived = Boolean(body.include_archived);
        const onlyFavorites = Boolean(body.only_favorites);
        const onlyCustomers = Boolean(body.only_customers);
        const offset = Number(body.page_offset ?? 0);
        const limit = Number(body.row_limit ?? 25);
        const plate = term.toUpperCase().replace(/[\s-]/g, "");
        const digits = (phone: string) => phone.replace(/[^0-9]/g, "").replace(/^55(?=\d{10,11}$)/, "");
        const rows = [...store.contacts.values()].filter(contact => {
          if (Boolean(contact.archived_at) !== includeArchived) return false;
          if (onlyFavorites && !contact.favorite) return false;
          if (onlyCustomers && !contact.customer_at) return false;
          const byName = contact.name.toLowerCase().includes(term.toLowerCase());
          const byPhone = /^[+0-9().\s-]+$/.test(term) && Boolean(digits(term)) && digits(contact.phone) === digits(term);
          const byPlate = [...store.assets.values()].some(asset => asset.contact_id === contact.id && asset.identifier.includes(plate));
          return byName || byPhone || byPlate;
        });
        return jsonResponse(200, rows.slice(offset, offset + limit));
      }

      case "save_studio_quote": {
        const docId = typeof body.document === "string" ? body.document : null;
        const expected = typeof body.expected === "number" ? body.expected : null;
        const requestId = String(body.request ?? "");
        const contactId = String(body.contact ?? "");
        const assetId = String(body.asset ?? "");
        const title = String(body.title ?? "");
        const expiresOn = String(body.expires_on ?? addDaysYmd(saoPauloTodayYmd(), 7));
        const rawLines = Array.isArray(body.lines) ? body.lines as StudioQuoteInput["lines"] : [];
        const contact = store.contacts.get(contactId);
        const asset = store.assets.get(assetId);
        if (!contact || !asset || asset.contact_id !== contactId) return jsonResponse(404, { code: "P0002" });
        if (rawLines.some(line => !store.services.get(line.service)?.active)) return jsonResponse(404, { code: "P0002" });
        const previous = docId ? store.quotes.get(docId) : undefined;
        if (docId && !previous) return jsonResponse(404, { code: "P0002" });
        if (previous && (previous.quote_sent_at || previous.current_version !== expected)) {
          return jsonResponse(409, { code: "40001" });
        }
        const requestKey = `${OPEN_STUDIO_ORG_ID}:${requestId}`;
        if (requestId && store.quoteRequests.has(requestKey)) {
          return jsonResponse(200, store.quoteRequests.get(requestKey));
        }
        const id = docId ?? randomUUID();
        const version = (previous?.current_version ?? 0) + 1;
        const total = rawLines.reduce((sum, line) => sum + line.quantity * line.unit_cents, 0);
        const quoteDetails = {
          studio: store.businessProfile.business_name || OPEN_STUDIO_NAME,
          vehicle: { brand: asset.brand, model: asset.model, plate: asset.identifier },
          lines: rawLines.map(line => ({ ...line, name: store.services.get(line.service)!.name })),
        };
        store.quotes.set(id, {
          id,
          organization_id: OPEN_STUDIO_ORG_ID,
          kind: "quote",
          title,
          contact_id: contactId,
          created_at: previous?.created_at ?? new Date().toISOString(),
          current_version: version,
          version,
          approved_version: null,
          quote_asset_id: assetId,
          quote_expires_at: new Date(Date.parse(expiresOn) + 86_400_000).toISOString(),
          quote_sent_at: null,
          quote_decided_at: null,
          quote_details: quoteDetails,
          snapshot: { title, client_name: contact.name, amount_cents: total, expires_on: expiresOn },
        });
        if (requestId) store.quoteRequests.set(requestKey, id);
        return jsonResponse(200, id);
      }

      case "issue_studio_quote_link": {
        const docId = String(body.document ?? "");
        const expected = Number(body.expected ?? 0);
        const requirePhone = Boolean(body.require_phone);
        const quote = store.quotes.get(docId);
        if (!quote) return jsonResponse(404, { code: "P0002" });
        if (quote.current_version !== expected || !["draft", "sent"].includes(quoteStatus(quote))) {
          return jsonResponse(409, { code: "40001" });
        }
        const phone = store.contacts.get(quote.contact_id)?.phone ?? "";
        if (requirePhone && !phone) return jsonResponse(422, { code: "P0422" });
        const secret = randomBytes(32).toString("hex");
        store.quoteLinks.set(quoteHash(secret), { id: docId, version: expected });
        quote.quote_sent_at ??= new Date().toISOString();
        return jsonResponse(200, { token: secret, phone });
      }

      case "read_studio_quote_link":
      case "decide_studio_quote_link": {
        const secret = typeof body.token === "string" ? body.token : "";
        const decision = body.decision === "approved" || body.decision === "declined" ? body.decision : null;
        const link = secret ? store.quoteLinks.get(quoteHash(secret)) : undefined;
        const quote = link ? store.quotes.get(link.id) : undefined;
        const decide = rpcName === "decide_studio_quote_link";
        if (!quote || quote.current_version !== link?.version) {
          return jsonResponse(200, decide ? { error: "not_found" } : null);
        }
        const status = quoteStatus(quote);
        if (decide && decision) {
          if (status === "expired") return jsonResponse(200, { error: "quote_expired" });
          if (status !== "sent") return jsonResponse(200, { error: "quote_decided" });
          quote.quote_decision = decision;
          quote.quote_decided_at = new Date().toISOString();
          quote.approved_version = decision === "approved" ? quote.current_version : null;
          return jsonResponse(200, { status: decision });
        }
        const { studio, vehicle, lines } = quote.quote_details;
        return jsonResponse(200, {
          studio,
          vehicle,
          lines: lines.map(({ service: _service, ...line }) => {
            void _service;
            return line;
          }),
          status,
          total_cents: quote.snapshot.amount_cents,
          expires_on: quote.snapshot.expires_on,
        });
      }

      case "create_resource_reservation": {
        const pResourceId = String(body.p_resource_id ?? "");
        const pKind = body.p_kind === "block" ? "block" : "reservation";
        const pStartsAt = String(body.p_starts_at ?? "");
        const pEndsAt = String(body.p_ends_at ?? "");
        if (!pResourceId || !pStartsAt || !pEndsAt || Date.parse(pEndsAt) <= Date.parse(pStartsAt)) {
          return jsonResponse(400, { code: "23514" });
        }
        const box = store.boxes.get(pResourceId);
        if (!box || !box.active) return jsonResponse(404, { code: "P0002" });
        const desc = String(body.p_service_description ?? "").trim();
        const notes = String(body.p_operational_notes ?? "").trim();
        const reason = String(body.p_block_reason ?? "").trim();
        const initialStatus = body.p_initial_status === "confirmed" ? "confirmed" : "pending_confirmation";
        if (pKind === "block") {
          if (!reason) return jsonResponse(400, { code: "23514" });
        } else {
          const contact = store.contacts.get(String(body.p_contact_id ?? ""));
          const asset = store.assets.get(String(body.p_asset_id ?? ""));
          const service = store.services.get(String(body.p_service_id ?? ""));
          if (!contact || !asset || asset.contact_id !== contact.id || !service || !service.active) {
            return jsonResponse(404, { code: "P0002" });
          }
          if (!desc) return jsonResponse(400, { code: "23514" });
        }
        if (hasSlotOverlap(store, OPEN_STUDIO_ORG_ID, pResourceId, pStartsAt, pEndsAt)) {
          return jsonResponse(409, { code: "23P01", message: "exclusion_violation" });
        }
        const id = randomUUID();
        const stamp = new Date().toISOString();
        const status: ReservationRow["status"] = pKind === "block" ? "blocked" : initialStatus;
        const startsIso = new Date(Date.parse(pStartsAt)).toISOString();
        const endsIso = new Date(Date.parse(pEndsAt)).toISOString();
        store.reservations.set(id, {
          id,
          organization_id: OPEN_STUDIO_ORG_ID,
          resource_id: pResourceId,
          kind: pKind,
          status,
          starts_at: startsIso,
          ends_at: endsIso,
          contact_id: pKind === "block" ? null : String(body.p_contact_id),
          asset_id: pKind === "block" ? null : String(body.p_asset_id),
          service_id: pKind === "block" ? null : String(body.p_service_id),
          quote_document_id: pKind === "block" ? null : (typeof body.p_quote_document_id === "string" ? body.p_quote_document_id : null),
          service_description: pKind === "block" ? "" : desc,
          operational_notes: notes,
          block_reason: pKind === "block" ? reason : "",
          rescheduled_from_id: null,
          revision: 1,
          created_by: OPEN_STUDIO_USER_ID,
          created_at: stamp,
          updated_at: stamp,
        });
        const eventId = randomUUID();
        store.reservationEvents.set(eventId, {
          id: eventId,
          organization_id: OPEN_STUDIO_ORG_ID,
          reservation_id: id,
          action: "created",
          actor_id: OPEN_STUDIO_USER_ID,
          previous_status: null,
          next_status: status,
          previous_resource_id: null,
          next_resource_id: pResourceId,
          previous_starts_at: null,
          previous_ends_at: null,
          next_starts_at: startsIso,
          next_ends_at: endsIso,
          note: pKind === "block" ? reason : "",
          created_at: stamp,
        });
        return jsonResponse(200, id);
      }

      case "transition_resource_reservation": {
        const resId = String(body.p_reservation_id ?? "");
        const action = String(body.p_action ?? "");
        const expectedRev = Number(body.p_expected_revision ?? 0);
        const current = store.reservations.get(resId);
        if (!current) return jsonResponse(404, { code: "P0002" });
        if (current.revision !== expectedRev || !activeSlotStatuses.has(current.status)) {
          return jsonResponse(409, { code: "40001" });
        }
        const stamp = new Date().toISOString();
        const note = String(body.p_note ?? "").trim();

        if (action === "reschedule") {
          const nextStarts = String(body.p_starts_at ?? "");
          const nextEnds = String(body.p_ends_at ?? "");
          const targetResource = typeof body.p_resource_id === "string" && body.p_resource_id ? body.p_resource_id : current.resource_id;
          if (!nextStarts || !nextEnds || Date.parse(nextEnds) <= Date.parse(nextStarts)) {
            return jsonResponse(400, { code: "23514" });
          }
          if (hasSlotOverlap(store, OPEN_STUDIO_ORG_ID, targetResource, nextStarts, nextEnds, current.id)) {
            return jsonResponse(409, { code: "23P01", message: "exclusion_violation" });
          }
          const startsIso = new Date(Date.parse(nextStarts)).toISOString();
          const endsIso = new Date(Date.parse(nextEnds)).toISOString();
          store.reservations.set(current.id, { ...current, status: "rescheduled", revision: current.revision + 1, updated_at: stamp });
          const newId = randomUUID();
          const nextStatus: ReservationRow["status"] = current.kind === "block" ? "blocked" : "pending_confirmation";
          store.reservations.set(newId, {
            ...current,
            id: newId,
            resource_id: targetResource,
            status: nextStatus,
            starts_at: startsIso,
            ends_at: endsIso,
            rescheduled_from_id: current.id,
            revision: 1,
            created_at: stamp,
            updated_at: stamp,
          });
          return jsonResponse(200, { id: newId, previous_id: current.id, status: nextStatus, revision: 1 });
        }

        if (action === "update_details") {
          const nextDesc = current.kind === "block" ? "" : (body.p_service_description == null ? current.service_description : String(body.p_service_description).trim());
          const nextNotes = body.p_operational_notes == null ? current.operational_notes : String(body.p_operational_notes).trim();
          const nextReason = current.kind === "block" ? (body.p_block_reason == null ? current.block_reason : String(body.p_block_reason).trim()) : "";
          const nextRevision = current.revision + 1;
          store.reservations.set(current.id, {
            ...current,
            service_description: nextDesc,
            operational_notes: nextNotes,
            block_reason: nextReason,
            revision: nextRevision,
            updated_at: stamp,
          });
          return jsonResponse(200, { id: current.id, status: current.status, revision: nextRevision });
        }

        const nextStatusMap: Record<string, ReservationRow["status"] | undefined> = {
          confirm: current.kind === "reservation" && current.status === "pending_confirmation" ? "confirmed" : undefined,
          no_show: current.kind === "reservation" ? "no_show" : undefined,
          complete: current.kind === "reservation" ? "completed" : undefined,
          cancel: "cancelled",
        };
        const nextStatus = nextStatusMap[action];
        if (!nextStatus) return jsonResponse(409, { code: "40001" });
        const nextRevision = current.revision + 1;
        store.reservations.set(current.id, { ...current, status: nextStatus, revision: nextRevision, updated_at: stamp });
        const eventId = randomUUID();
        store.reservationEvents.set(eventId, {
          id: eventId,
          organization_id: OPEN_STUDIO_ORG_ID,
          reservation_id: current.id,
          action: nextStatus,
          actor_id: OPEN_STUDIO_USER_ID,
          previous_status: current.status,
          next_status: nextStatus,
          previous_resource_id: null,
          next_resource_id: null,
          previous_starts_at: null,
          previous_ends_at: null,
          next_starts_at: null,
          next_ends_at: null,
          note,
          created_at: stamp,
        });
        return jsonResponse(200, { id: current.id, status: nextStatus, revision: nextRevision });
      }

      case "start_service_attendance": {
        const resId = String(body.reservation ?? "");
        const res = store.reservations.get(resId);
        if (!res) return jsonResponse(404, { code: "P0002" });
        const existing = [...store.attendances.values()].find(item => item.reservation_id === resId);
        if (existing) return jsonResponse(200, existing.id);
        if (res.kind !== "reservation" || !res.contact_id || !res.asset_id || !res.service_id) {
          return jsonResponse(400, { code: "23514" });
        }
        if (res.status !== "confirmed") return jsonResponse(409, { code: "P0409" });
        const service = store.services.get(res.service_id);
        if (!service) return jsonResponse(404, { code: "P0002" });
        const id = randomUUID();
        const stamp = new Date().toISOString();
        store.attendances.set(id, {
          id,
          organization_id: OPEN_STUDIO_ORG_ID,
          reservation_id: res.id,
          resource_id: res.resource_id,
          contact_id: res.contact_id,
          asset_id: res.asset_id,
          service_id: res.service_id,
          service_name: service.name,
          service_description: res.service_description,
          stage: "arrived",
          arrived_at: stamp,
          started_at: null,
          ready_at: null,
          delivered_at: null,
          next_maintenance_on: null,
          skip_maintenance_reason: "",
          revision: 1,
          created_by: OPEN_STUDIO_USER_ID,
          created_at: stamp,
          updated_at: stamp,
        });
        return jsonResponse(200, id);
      }

      case "advance_service_attendance": {
        const attId = String(body.attendance ?? "");
        const expectedRev = Number(body.expected_revision ?? 0);
        const nextStage = String(body.next_stage ?? "") as AttendanceRow["stage"];
        const current = store.attendances.get(attId);
        if (!current) return jsonResponse(404, { code: "P0002" });
        if (current.revision !== expectedRev) return jsonResponse(409, { code: "40001" });
        const validNext =
          (current.stage === "arrived" && nextStage === "in_progress") ||
          (current.stage === "in_progress" && nextStage === "ready") ||
          (current.stage === "ready" && nextStage === "delivered");
        if (!validNext) return jsonResponse(409, { code: "P0409" });
        const stamp = new Date().toISOString();
        const nextRevision = current.revision + 1;
        let maintenanceReturnId: string | null = null;

        if (nextStage === "in_progress") {
          store.attendances.set(current.id, { ...current, stage: "in_progress", started_at: stamp, revision: nextRevision, updated_at: stamp });
        } else if (nextStage === "ready") {
          store.attendances.set(current.id, { ...current, stage: "ready", ready_at: stamp, revision: nextRevision, updated_at: stamp });
        } else {
          const nextMaint = typeof body.next_maintenance_on === "string" && body.next_maintenance_on ? body.next_maintenance_on : null;
          const skipTrimmed = String(body.skip_reason ?? "").trim();
          if (!nextMaint && !skipTrimmed) return jsonResponse(422, { code: "P0422" });
          store.attendances.set(current.id, {
            ...current,
            stage: "delivered",
            delivered_at: stamp,
            next_maintenance_on: nextMaint,
            skip_maintenance_reason: nextMaint ? "" : skipTrimmed,
            revision: nextRevision,
            updated_at: stamp,
          });
          const res = store.reservations.get(current.reservation_id);
          if (res && res.status !== "completed") {
            store.reservations.set(res.id, { ...res, status: "completed", revision: res.revision + 1, updated_at: stamp });
          }
          const asset = store.assets.get(current.asset_id);
          if (asset) {
            store.assets.set(asset.id, {
              ...asset,
              last_service_name: current.service_name,
              last_service_at: stamp,
              next_maintenance_on: nextMaint,
            });
          }
          if (nextMaint) {
            maintenanceReturnId = randomUUID();
            store.returns.set(maintenanceReturnId, {
              id: maintenanceReturnId,
              organization_id: OPEN_STUDIO_ORG_ID,
              attendance_id: current.id,
              contact_id: current.contact_id,
              asset_id: current.asset_id,
              service_id: current.service_id,
              service_name: current.service_name,
              due_on: nextMaint,
              status: "pending",
              contacted_at: null,
              completed_at: null,
              generated_reservation: false,
              generated_reservation_id: null,
              notes: "",
              revision: 1,
              created_at: stamp,
              updated_at: stamp,
            });
          }
        }
        return jsonResponse(200, {
          id: current.id,
          stage: nextStage,
          revision: nextRevision,
          maintenance_return_id: maintenanceReturnId,
        });
      }

      case "update_maintenance_return": {
        const retId = String(body.return_id ?? "");
        const expectedRev = Number(body.expected_revision ?? 0);
        const action = String(body.action ?? "");
        const current = store.returns.get(retId);
        if (!current) return jsonResponse(404, { code: "P0002" });
        if (current.revision !== expectedRev) return jsonResponse(409, { code: "40001" });
        if (current.status === "completed") return jsonResponse(409, { code: "P0409" });
        const stamp = new Date().toISOString();
        const nextRevision = current.revision + 1;
        const nextNotes = body.notes == null ? current.notes : String(body.notes).trim();

        if (action === "mark_contacted") {
          store.returns.set(current.id, {
            ...current,
            status: "contacted",
            contacted_at: current.contacted_at ?? stamp,
            notes: nextNotes,
            revision: nextRevision,
            updated_at: stamp,
          });
          return jsonResponse(200, { id: current.id, status: "contacted", revision: nextRevision, generated_reservation: false });
        }

        const genRes = Boolean(body.generated_reservation);
        const genResId = typeof body.generated_reservation_id === "string" && body.generated_reservation_id ? body.generated_reservation_id : null;
        store.returns.set(current.id, {
          ...current,
          status: "completed",
          contacted_at: current.contacted_at ?? stamp,
          completed_at: stamp,
          generated_reservation: genRes,
          generated_reservation_id: genResId,
          notes: nextNotes,
          revision: nextRevision,
          updated_at: stamp,
        });
        return jsonResponse(200, { id: current.id, status: "completed", revision: nextRevision, generated_reservation: genRes });
      }

      case "workspace_search":
        return jsonResponse(200, []);

      default:
        return jsonResponse(200, null);
    }
  }

  return jsonResponse(404, { code: "open_studio_unsupported", message: `${method} ${pathname}` });
}

function openStudioUserObject(): User {
  return {
    id: OPEN_STUDIO_USER_ID,
    aud: "authenticated",
    role: "authenticated",
    email: OPEN_STUDIO_EMAIL,
    app_metadata: { provider: "open_studio", providers: ["open_studio"] },
    user_metadata: {
      full_name: OPEN_STUDIO_DISPLAY_NAME,
      studio_name: OPEN_STUDIO_NAME,
    },
    created_at: "2026-01-01T00:00:00.000Z",
  };
}

function createOpenStudioClient(): SupabaseClient {
  return createClient("http://open-studio.saints.local", "sb_publishable_open_studio", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: openStudioFetch },
  });
}

export function openStudioIdentity() {
  return {
    client: createOpenStudioClient(),
    user: openStudioUserObject(),
  };
}

export function openStudioPublicClient() {
  return createOpenStudioClient();
}
