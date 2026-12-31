import { z } from "../../lib/validation.mjs";

const DEFAULT_TIME_ZONE = "America/Sao_Paulo";

function addCalendarDays(date: string, days: number): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

export const DEFAULT_AGENDA_START_HOUR = 8;
export const DEFAULT_AGENDA_END_HOUR = 18;

export const agendaViews = ["day", "week"] as const;
export const agendaViewSchema = z.enum(agendaViews);
export type AgendaView = z.infer<typeof agendaViewSchema>;

export const reservationKinds = ["reservation", "block"] as const;
export const reservationKindSchema = z.enum(reservationKinds);
export type ReservationKind = z.infer<typeof reservationKindSchema>;

export const reservationStatuses = [
  "pending_confirmation",
  "confirmed",
  "in_progress",
  "rescheduled",
  "no_show",
  "cancelled",
  "completed",
  "blocked",
] as const;
export const reservationStatusSchema = z.enum(reservationStatuses);
export type ReservationStatus = z.infer<typeof reservationStatusSchema>;

export const activeSlotStatuses = ["pending_confirmation", "confirmed", "in_progress", "blocked"] as const;

export const reservationEventActions = [
  "created",
  "confirmed",
  "started",
  "rescheduled",
  "no_show",
  "cancelled",
  "completed",
  "details_updated",
] as const;
export const reservationEventActionSchema = z.enum(reservationEventActions);
export type ReservationEventAction = z.infer<typeof reservationEventActionSchema>;

export const reservationStatusLabels: Record<ReservationStatus, string> = {
  pending_confirmation: "Aguardando confirmação",
  confirmed: "Confirmado",
  in_progress: "Em andamento",
  rescheduled: "Remarcado",
  no_show: "Não compareceu",
  cancelled: "Cancelado",
  completed: "Concluído",
  blocked: "Bloqueado",
};

export const reservationKindLabels: Record<ReservationKind, string> = {
  reservation: "Reserva",
  block: "Bloqueio",
};

export const reservationEventLabels: Record<ReservationEventAction, string> = {
  created: "Agendamento criado",
  confirmed: "Presença confirmada",
  started: "Serviço iniciado",
  rescheduled: "Horário remarcado",
  no_show: "Não compareceu",
  cancelled: "Cancelado",
  completed: "Serviço concluído",
  details_updated: "Detalhes atualizados",
};

const isoDateTime = z.iso.datetime({ offset: true, message: "Informe data e horário válidos." });
const expectedRevision = z.int().positive().max(2147483646);
const serviceDescriptionField = z
  .string()
  .trim()
  .min(1, "Descreva o serviço que será executado no dia.")
  .max(1200, "Use até 1.200 caracteres na descrição do serviço.");
const operationalNotesField = z
  .string()
  .trim()
  .max(1200, "Use até 1.200 caracteres nas observações operacionais.");
const blockReasonField = z
  .string()
  .trim()
  .min(1, "Informe o motivo do bloqueio do box.")
  .max(400, "Use até 400 caracteres no motivo do bloqueio.");
const eventNoteField = z
  .string()
  .trim()
  .max(400, "Use até 400 caracteres na observação do registro.");

const validWindow = (value: { starts_at: string; ends_at: string }) =>
  Date.parse(value.ends_at) > Date.parse(value.starts_at);

const invalidWindowMessage = {
  path: ["ends_at"],
  message: "O horário de término precisa ser depois do início.",
};

export const agendaQuerySchema = z.strictObject({
  view: agendaViewSchema.default("day"),
  date: z.iso.date().optional(),
  resourceId: z.uuid().optional(),
  includeSunday: z.boolean().default(false),
});
export type AgendaQueryInput = z.input<typeof agendaQuerySchema>;
export type AgendaQuery = z.output<typeof agendaQuerySchema>;

export const createBookingSchema = z
  .strictObject({
    kind: z.literal("reservation"),
    resource_id: z.uuid("Selecione um box ativo."),
    starts_at: isoDateTime,
    ends_at: isoDateTime,
    contact_id: z.uuid("Selecione um cliente."),
    asset_id: z.uuid("Selecione um veículo do cliente."),
    service_id: z.uuid("Selecione um serviço do catálogo."),
    quote_document_id: z.uuid().nullable().optional(),
    service_description: serviceDescriptionField,
    operational_notes: operationalNotesField.default(""),
    initial_status: z.enum(["pending_confirmation", "confirmed"]).default("pending_confirmation"),
  })
  .refine(validWindow, invalidWindowMessage);

export const createBlockSchema = z
  .strictObject({
    kind: z.literal("block"),
    resource_id: z.uuid("Selecione um box ativo."),
    starts_at: isoDateTime,
    ends_at: isoDateTime,
    block_reason: blockReasonField,
    operational_notes: operationalNotesField.default(""),
  })
  .refine(validWindow, invalidWindowMessage);

export const createReservationSchema = z.discriminatedUnion("kind", [
  createBookingSchema,
  createBlockSchema,
]);
export type CreateReservationInput = z.input<typeof createReservationSchema>;
export type CreateReservationCommand = z.output<typeof createReservationSchema>;

const confirmTransitionSchema = z.strictObject({
  action: z.literal("confirm"),
  expected_revision: expectedRevision,
  note: eventNoteField.default(""),
});

const rescheduleTransitionSchema = z
  .strictObject({
    action: z.literal("reschedule"),
    expected_revision: expectedRevision,
    resource_id: z.uuid().optional(),
    starts_at: isoDateTime,
    ends_at: isoDateTime,
    note: eventNoteField.default(""),
  })
  .refine(validWindow, invalidWindowMessage);

const noShowTransitionSchema = z.strictObject({
  action: z.literal("no_show"),
  expected_revision: expectedRevision,
  note: eventNoteField.default(""),
});

const startTransitionSchema = z.strictObject({
  action: z.literal("start"),
  expected_revision: expectedRevision,
  note: eventNoteField.default(""),
});

const cancelTransitionSchema = z.strictObject({
  action: z.literal("cancel"),
  expected_revision: expectedRevision,
  note: eventNoteField.default(""),
});

const completeTransitionSchema = z.strictObject({
  action: z.literal("complete"),
  expected_revision: expectedRevision,
  note: eventNoteField.default(""),
});

const updateDetailsTransitionSchema = z
  .strictObject({
    action: z.literal("update_details"),
    expected_revision: expectedRevision,
    service_description: serviceDescriptionField.optional(),
    operational_notes: operationalNotesField.optional(),
    block_reason: blockReasonField.optional(),
    note: eventNoteField.default(""),
  })
  .refine(
    value =>
      value.service_description !== undefined ||
      value.operational_notes !== undefined ||
      value.block_reason !== undefined,
    { message: "Informe ao menos um campo para atualizar." },
  );

export const transitionReservationSchema = z.discriminatedUnion("action", [
  confirmTransitionSchema,
  rescheduleTransitionSchema,
  noShowTransitionSchema,
  startTransitionSchema,
  cancelTransitionSchema,
  completeTransitionSchema,
  updateDetailsTransitionSchema,
]);
export type TransitionReservationInput = z.input<typeof transitionReservationSchema>;
export type TransitionReservationCommand = z.output<typeof transitionReservationSchema>;
export type ReservationTransitionAction = TransitionReservationCommand["action"];

export type ReservationEvent = {
  id: string;
  reservation_id: string;
  action: ReservationEventAction;
  actor_id: string | null;
  previous_status: ReservationStatus | null;
  next_status: ReservationStatus;
  previous_resource_id: string | null;
  next_resource_id: string | null;
  previous_starts_at: string | null;
  previous_ends_at: string | null;
  next_starts_at: string | null;
  next_ends_at: string | null;
  note: string;
  created_at: string;
};

export type AgendaReservation = {
  id: string;
  organization_id: string;
  resource_id: string;
  resource_name: string;
  kind: ReservationKind;
  status: ReservationStatus;
  starts_at: string;
  ends_at: string;
  contact_id: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  asset_id: string | null;
  vehicle_brand: string | null;
  vehicle_model: string | null;
  vehicle_plate: string | null;
  service_id: string | null;
  service_name: string | null;
  service_duration_value: number | null;
  service_duration_unit: "hours" | "days" | null;
  quote_document_id: string | null;
  quote_title: string | null;
  quote_status: string | null;
  service_description: string;
  operational_notes: string;
  block_reason: string;
  rescheduled_from_id: string | null;
  revision: number;
  created_at: string;
  updated_at: string;
  events: ReservationEvent[];
};

export type AgendaResource = {
  id: string;
  name: string;
  description: string;
  display_order: number;
  active: boolean;
};

export type AgendaServiceOption = {
  id: string;
  name: string;
  duration_value: number;
  duration_unit: "hours" | "days";
  base_price_cents: number;
};

export type AgendaAssetOption = {
  id: string;
  contact_id: string;
  brand: string;
  model: string;
  identifier: string;
};

export type AgendaContactOption = {
  id: string;
  name: string;
  phone: string;
  assets: AgendaAssetOption[];
};

export type AgendaApprovedQuoteOption = {
  id: string;
  title: string;
  contact_id: string;
  client_name: string;
  asset_id: string;
  vehicle_brand: string;
  vehicle_model: string;
  vehicle_plate: string;
  primary_service_id: string | null;
  primary_service_name: string | null;
  total_cents: number;
  suggested_description: string;
};

export type AgendaQuotePrefill = {
  quote_document_id: string;
  quote_title: string;
  quote_status: "approved";
  contact_id: string;
  contact_name: string;
  contact_phone: string;
  asset_id: string;
  vehicle_brand: string;
  vehicle_model: string;
  vehicle_plate: string;
  service_id: string | null;
  service_name: string | null;
  service_duration_value: number | null;
  service_duration_unit: "hours" | "days" | null;
  service_description: string;
};

export type AgendaFormOptions = {
  resources: AgendaResource[];
  services: AgendaServiceOption[];
  contacts: AgendaContactOption[];
  approvedQuotes: AgendaApprovedQuoteOption[];
};

export type AgendaSnapshot = {
  organizationId: string;
  timeZone: string;
  view: AgendaView;
  date: string;
  rangeStart: string;
  rangeEnd: string;
  includeSunday: boolean;
  resourceId: string | null;
  canWrite: boolean;
  resources: AgendaResource[];
  reservations: AgendaReservation[];
};

export type CreateReservationResult = {
  id: string;
  reservation: AgendaReservation;
};

export type TransitionReservationResult = {
  id: string;
  previous_id?: string;
  reservation: AgendaReservation;
};

export function isActiveSlotStatus(status: ReservationStatus): boolean {
  return status === "pending_confirmation" || status === "confirmed" || status === "blocked";
}

export function agendaWeekBounds(date: string, includeSunday = false): {
  start: string;
  end: string;
  days: string[];
} {
  const anchor = new Date(`${date}T12:00:00Z`);
  const weekday = anchor.getUTCDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const diffToMonday = weekday === 0 ? -6 : 1 - weekday;
  const start = addCalendarDays(date, diffToMonday);
  const totalDays = includeSunday ? 7 : 6;
  const days = Array.from({ length: totalDays }, (_, index) => addCalendarDays(start, index));
  return { start, end: days[days.length - 1], days };
}

export function computeReservationEndIso(
  startsAtIso: string,
  durationValue: number,
  durationUnit: "hours" | "days",
): string {
  const startMs = Date.parse(startsAtIso);
  if (!Number.isFinite(startMs) || durationValue <= 0) return startsAtIso;
  const multiplier = durationUnit === "days" ? 24 * 60 * 60 * 1000 : 60 * 60 * 1000;
  return new Date(startMs + Math.round(durationValue * multiplier)).toISOString();
}

export function agendaUrl(
  organization: string,
  values?: {
    view?: AgendaView;
    date?: string;
    box?: string | null;
    resourceId?: string | null;
    includeSunday?: boolean;
    novo?: boolean;
    quote?: string;
    quoteId?: string;
    reservationId?: string;
  },
): string {
  const params = new URLSearchParams({ organization });
  if (values?.view && values.view !== "day") params.set("view", values.view);
  if (values?.date) params.set("date", values.date);
  const resource = values?.box ?? values?.resourceId;
  if (resource) params.set("box", resource);
  if (values?.includeSunday) params.set("sunday", "1");
  if (values?.novo) params.set("novo", "1");
  const quote = values?.quote ?? values?.quoteId;
  if (quote) params.set("quote", quote);
  if (values?.reservationId) params.set("reservationId", values.reservationId);
  return `/app/agenda?${params}`;
}

export function localCalendarDate(iso: string, timeZone = DEFAULT_TIME_ZONE): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(iso));
  return ["year", "month", "day"]
    .map(key => parts.find(part => part.type === key)?.value ?? "")
    .join("-");
}

export type MultiDaySpanInfo = {
  isMultiDay: boolean;
  startDate: string;
  endDate: string;
  dayIndex: number;
  totalDays: number;
  label: string | null;
};

export function reservationMultiDayInfo(
  startsAt: string,
  endsAt: string,
  currentDate: string,
  timeZone = DEFAULT_TIME_ZONE,
): MultiDaySpanInfo {
  const startDate = localCalendarDate(startsAt, timeZone);
  const endInstant = Math.max(Date.parse(startsAt), Date.parse(endsAt) - 1);
  const endDate = localCalendarDate(new Date(endInstant).toISOString(), timeZone);
  const startDayMs = Date.parse(`${startDate}T00:00:00Z`);
  const endDayMs = Date.parse(`${endDate}T00:00:00Z`);
  const currentDayMs = Date.parse(`${currentDate}T00:00:00Z`);
  const totalDays = Math.max(1, Math.round((endDayMs - startDayMs) / 86_400_000) + 1);
  const rawIndex = Math.round((currentDayMs - startDayMs) / 86_400_000) + 1;
  const dayIndex = Math.min(totalDays, Math.max(1, rawIndex));
  const isMultiDay = totalDays > 1;
  return {
    isMultiDay,
    startDate,
    endDate,
    dayIndex,
    totalDays,
    label: isMultiDay ? `Dia ${dayIndex}/${totalDays}` : null,
  };
}

export function formatSlotTimeRange(
  startsAt: string,
  endsAt: string,
  timeZone = DEFAULT_TIME_ZONE,
): string {
  const startDate = new Date(startsAt);
  const endDate = new Date(endsAt);
  const dayFmt = new Intl.DateTimeFormat("pt-BR", { timeZone, day: "2-digit", month: "2-digit" });
  const timeFmt = new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const sameDay = dayFmt.format(startDate) === dayFmt.format(endDate);
  if (sameDay) {
    return `${timeFmt.format(startDate)}–${timeFmt.format(endDate)}`;
  }
  return `${dayFmt.format(startDate)} ${timeFmt.format(startDate)} → ${dayFmt.format(endDate)} ${timeFmt.format(endDate)}`;
}
