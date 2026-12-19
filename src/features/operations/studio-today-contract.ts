import { z } from "../../lib/validation.mjs";

const DEFAULT_TIME_ZONE = "America/Sao_Paulo";

export const attendanceStages = ["arrived", "in_progress", "ready", "delivered"] as const;
export const attendanceStageSchema = z.enum(attendanceStages);
export type AttendanceStage = z.infer<typeof attendanceStageSchema>;

export const attendanceStageLabels: Record<AttendanceStage, string> = {
  arrived: "Chegada registrada",
  in_progress: "Em execução",
  ready: "Pronto para entrega",
  delivered: "Entregue",
};

export const attendanceStageShortLabels: Record<AttendanceStage, string> = {
  arrived: "Chegada",
  in_progress: "Em execução",
  ready: "Pronto",
  delivered: "Entregue",
};

export const attendanceNextStage: Record<AttendanceStage, AttendanceStage | null> = {
  arrived: "in_progress",
  in_progress: "ready",
  ready: "delivered",
  delivered: null,
};

export const attendanceNextActionLabels: Record<Exclude<AttendanceStage, "delivered">, string> = {
  arrived: "Iniciar execução",
  in_progress: "Marcar pronto para entrega",
  ready: "Registrar entrega",
};

export const maintenanceReturnStatuses = ["pending", "contacted", "completed"] as const;
export const maintenanceReturnStatusSchema = z.enum(maintenanceReturnStatuses);
export type MaintenanceReturnStatus = z.infer<typeof maintenanceReturnStatusSchema>;

export const maintenanceReturnStatusLabels: Record<MaintenanceReturnStatus, string> = {
  pending: "Pendente",
  contacted: "Contatado",
  completed: "Concluído",
};

export const returnsFilterStatuses = ["all", "open", ...maintenanceReturnStatuses] as const;
export const returnsFilterStatusSchema = z.enum(returnsFilterStatuses);
export type ReturnsFilterStatus = z.infer<typeof returnsFilterStatusSchema>;

const expectedRevision = z.int().positive().max(2147483646);
const skipReasonField = z.string().trim().max(400, "Use até 400 caracteres na justificativa.");
const returnNotesField = z.string().trim().max(800, "Use até 800 caracteres nas observações.");

export const todayQuerySchema = z.strictObject({
  date: z.iso.date("Informe uma data válida.").optional(),
});
export type TodayQueryInput = z.input<typeof todayQuerySchema>;
export type TodayQuery = z.output<typeof todayQuerySchema>;

export const startAttendanceSchema = z.strictObject({
  reservation_id: z.uuid("Selecione uma reserva confirmada."),
});
export type StartAttendanceInput = z.input<typeof startAttendanceSchema>;
export type StartAttendanceCommand = z.output<typeof startAttendanceSchema>;

export const advanceAttendanceBaseSchema = z.strictObject({
  expected_revision: expectedRevision,
  next_stage: z.enum(["in_progress", "ready", "delivered"]),
  next_maintenance_on: z.iso
    .date("Informe uma data válida para a próxima manutenção.")
    .nullable()
    .optional(),
  skip_maintenance_reason: skipReasonField.nullable().optional(),
});

export const advanceAttendanceSchema = advanceAttendanceBaseSchema.superRefine((value, ctx) => {
  if (value.next_stage === "delivered") {
    const hasDate = Boolean(value.next_maintenance_on);
    const hasReason = Boolean(value.skip_maintenance_reason?.trim());
    if (!hasDate && !hasReason) {
      ctx.addIssue({
        code: "custom",
        path: ["next_maintenance_on"],
        message: "Informe a data da próxima manutenção ou registre uma justificativa explícita.",
      });
    }
  }
});
export type AdvanceAttendanceInput = z.input<typeof advanceAttendanceSchema>;
export type AdvanceAttendanceCommand = z.output<typeof advanceAttendanceSchema>;

export const returnsQuerySchema = z.strictObject({
  status: returnsFilterStatusSchema.default("all"),
});
export type ReturnsQueryInput = z.input<typeof returnsQuerySchema>;
export type ReturnsQuery = z.output<typeof returnsQuerySchema>;

const markContactedReturnSchema = z.strictObject({
  action: z.literal("mark_contacted"),
  expected_revision: expectedRevision,
  notes: returnNotesField.optional(),
});

const completeReturnSchema = z
  .strictObject({
    action: z.literal("complete"),
    expected_revision: expectedRevision,
    generated_reservation: z.boolean().default(false),
    generated_reservation_id: z.uuid().nullable().optional(),
    notes: returnNotesField.optional(),
  })
  .refine(
    value => !value.generated_reservation_id || value.generated_reservation,
    {
      path: ["generated_reservation"],
      message: "Marque que o retorno gerou reserva ao vincular um agendamento.",
    },
  );

export const updateReturnSchema = z.discriminatedUnion("action", [
  markContactedReturnSchema,
  completeReturnSchema,
]);
export type UpdateReturnInput = z.input<typeof updateReturnSchema>;
export type UpdateReturnCommand = z.output<typeof updateReturnSchema>;

export type StudioServiceAttendance = {
  id: string;
  organization_id: string;
  reservation_id: string;
  resource_id: string;
  resource_name: string;
  contact_id: string;
  contact_name: string;
  contact_phone: string;
  asset_id: string;
  vehicle_brand: string;
  vehicle_model: string;
  vehicle_plate: string;
  service_id: string;
  service_name: string;
  service_description: string;
  stage: AttendanceStage;
  arrived_at: string;
  started_at: string | null;
  ready_at: string | null;
  delivered_at: string | null;
  next_maintenance_on: string | null;
  skip_maintenance_reason: string;
  revision: number;
  created_at: string;
  updated_at: string;
};

export type StudioTodayEntry = {
  reservation_id: string;
  resource_id: string;
  resource_name: string;
  reservation_status: "confirmed" | "completed";
  reservation_revision: number;
  starts_at: string;
  ends_at: string;
  contact_id: string;
  contact_name: string;
  contact_phone: string;
  asset_id: string;
  vehicle_brand: string;
  vehicle_model: string;
  vehicle_plate: string;
  service_id: string;
  service_name: string;
  service_description: string;
  operational_notes: string;
  attendance: StudioServiceAttendance | null;
};

export type StudioTodayBox = {
  id: string;
  name: string;
  description: string;
  display_order: number;
  entries: StudioTodayEntry[];
};

export type StudioMaintenanceReturn = {
  id: string;
  organization_id: string;
  attendance_id: string;
  contact_id: string;
  contact_name: string;
  contact_phone: string;
  asset_id: string;
  vehicle_brand: string;
  vehicle_model: string;
  vehicle_plate: string;
  service_id: string;
  service_name: string;
  due_on: string;
  status: MaintenanceReturnStatus;
  contacted_at: string | null;
  completed_at: string | null;
  generated_reservation: boolean;
  generated_reservation_id: string | null;
  notes: string;
  revision: number;
  created_at: string;
  updated_at: string;
};

export type StudioTodaySummary = {
  vehiclesInBoxes: number;
  awaitingArrival: number;
  arrived: number;
  inProgress: number;
  readyForDelivery: number;
  delivered: number;
  pendingReturns: number;
  pendingConfirmation: number;
};

export type StudioTodaySnapshot = {
  organizationId: string;
  timeZone: string;
  date: string;
  canWrite: boolean;
  boxes: StudioTodayBox[];
  returns: StudioMaintenanceReturn[];
  summary: StudioTodaySummary;
};

export type StudioReturnsSnapshot = {
  organizationId: string;
  timeZone: string;
  today: string;
  canWrite: boolean;
  returns: StudioMaintenanceReturn[];
  counts: {
    pending: number;
    contacted: number;
    completed: number;
    total: number;
  };
};

export type StartAttendanceResult = {
  id: string;
  attendance: StudioServiceAttendance;
};

export type AdvanceAttendanceResult = {
  id: string;
  attendance: StudioServiceAttendance;
  maintenance_return: StudioMaintenanceReturn | null;
};

export type UpdateReturnResult = {
  id: string;
  maintenance_return: StudioMaintenanceReturn;
};

function addDaysYmd(dateYmd: string, days: number): string {
  const parsed = new Date(`${dateYmd}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateYmd;
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

function normalizeText(value: string): string {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

export function suggestNextMaintenanceDays(serviceName: string | null | undefined): number {
  const normalized = normalizeText(serviceName ?? "");
  if (/\bppf\b|pelicula/.test(normalized)) return 180;
  if (/polimento|correcao/.test(normalized)) return 120;
  if (/vitrific|\bceram|\bcoating/.test(normalized)) return 90;
  if (/lavagem|selante|higieniz|enceramento|\bcera\b|limpeza/.test(normalized)) return 30;
  return 90;
}

export function suggestNextMaintenanceDate(
  serviceName: string | null | undefined,
  fromDateYmd: string,
): string {
  return addDaysYmd(fromDateYmd, suggestNextMaintenanceDays(serviceName));
}

export function formatYmdPtBr(ymd: string | null | undefined): string {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return "";
  const [year, month, day] = ymd.split("-");
  return `${day}/${month}/${year}`;
}

export function formatShortDayPtBr(ymd: string | null | undefined): string {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return "";
  const [, month, day] = ymd.split("-");
  return `${day}/${month}`;
}

export function formatTimePtBr(
  iso: string | null | undefined,
  timeZone = DEFAULT_TIME_ZONE,
): string {
  if (!iso) return "";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(parsed);
}

export function buildManualReturnWhatsAppUrl(
  phone: string | null | undefined,
  message: string,
): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) return null;
  const normalized = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
  const trimmed = message.trim();
  return trimmed
    ? `https://wa.me/${normalized}?text=${encodeURIComponent(trimmed)}`
    : `https://wa.me/${normalized}`;
}

export function defaultReturnWhatsAppMessage(params: {
  clientName: string;
  vehicleLabel: string;
  plate?: string | null;
  serviceName?: string | null;
  dueOn?: string | null;
}): string {
  const client = params.clientName.trim() || "cliente";
  const vehicle = params.vehicleLabel.trim() || "veículo";
  const platePart = params.plate?.trim() ? ` (${params.plate.trim().toUpperCase()})` : "";
  const servicePart = params.serviceName?.trim()
    ? ` referente ao serviço de ${params.serviceName.trim()}`
    : "";
  const formattedDate = formatYmdPtBr(params.dueOn);
  const duePart = formattedDate ? `, prevista para ${formattedDate}` : "";
  return `Olá, ${client}! Tudo bem? Passando para lembrar da manutenção recomendada do seu ${vehicle}${platePart}${servicePart}${duePart}. Podemos agendar o melhor horário para você no estúdio?`;
}

export type ReturnDueInfo = {
  bucket: "overdue" | "today" | "upcoming" | "future";
  daysDiff: number;
  label: string;
};

export function classifyReturnDue(dueOn: string, todayYmd: string): ReturnDueInfo {
  const dueMs = Date.parse(`${dueOn}T00:00:00Z`);
  const todayMs = Date.parse(`${todayYmd}T00:00:00Z`);
  const daysDiff =
    Number.isFinite(dueMs) && Number.isFinite(todayMs)
      ? Math.round((dueMs - todayMs) / 86_400_000)
      : 0;
  const shortDay = formatShortDayPtBr(dueOn);

  if (daysDiff < 0) {
    const abs = Math.abs(daysDiff);
    return {
      bucket: "overdue",
      daysDiff,
      label: abs === 1 ? `Atrasado há 1 dia · ${shortDay}` : `Atrasado há ${abs} dias · ${shortDay}`,
    };
  }
  if (daysDiff === 0) {
    return { bucket: "today", daysDiff: 0, label: `Hoje · ${shortDay}` };
  }
  if (daysDiff <= 14) {
    return {
      bucket: "upcoming",
      daysDiff,
      label: daysDiff === 1 ? `Em 1 dia · ${shortDay}` : `Em ${daysDiff} dias · ${shortDay}`,
    };
  }
  return {
    bucket: "future",
    daysDiff,
    label: `Em ${daysDiff} dias · ${shortDay}`,
  };
}

export function todayUrl(organization: string, values?: { date?: string }): string {
  const params = new URLSearchParams({ organization });
  if (values?.date) params.set("date", values.date);
  return `/app?${params}`;
}
