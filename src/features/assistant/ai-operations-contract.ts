import { z } from "../../lib/validation.mjs";

export const aiWorkspaceRoles = ["owner", "admin", "member", "viewer"] as const;
export const aiWorkspaceRoleSchema = z.enum(aiWorkspaceRoles);
export type AiWorkspaceRole = z.infer<typeof aiWorkspaceRoleSchema>;

export const aiRoleLabels: Record<AiWorkspaceRole, string> = {
  owner: "Dono",
  admin: "Administrador",
  member: "Recepção / equipe",
  viewer: "Consulta",
};

export const aiWorkspaceSegments = ["estetica_automotiva", "geral"] as const;
export const aiWorkspaceSegmentSchema = z.enum(aiWorkspaceSegments);
export type AiWorkspaceSegment = z.infer<typeof aiWorkspaceSegmentSchema>;

export const aiSegmentLabels: Record<AiWorkspaceSegment, string> = {
  estetica_automotiva: "Estética automotiva",
  geral: "Workspace geral",
};

export const aiScreens = [
  "assistant",
  "today",
  "agenda",
  "quotes",
  "clients",
  "sales",
  "settings",
  "media",
  "other",
] as const;
export const aiScreenSchema = z.enum(aiScreens);
export type AiScreen = z.infer<typeof aiScreenSchema>;

export const aiToolCategories = [
  "read",
  "write_operational",
  "write_owner_only",
  "whatsapp",
  "media",
  "help",
] as const;
export type AiToolCategory = (typeof aiToolCategories)[number];

export const aiReadToolNames = [
  "read_today_summary",
  "read_agenda",
  "read_quotes",
  "read_clients",
  "read_catalog",
  "read_returns",
  "read_deals",
  "read_workspace_profile",
  "diagnose_weekly_open_slots",
  "diagnose_stale_quotes",
] as const;
export const aiReadToolNameSchema = z.enum(aiReadToolNames);
export type AiReadToolName = z.infer<typeof aiReadToolNameSchema>;

export const aiOperationalWriteTools = [
  "create_contact",
  "link_vehicle",
  "create_studio_quote",
  "create_reservation",
  "transition_reservation",
  "start_attendance",
  "advance_attendance",
  "update_maintenance_return",
  "create_deal",
  "update_deal_stage",
  "create_proposal_document",
] as const;
export const aiOperationalWriteToolSchema = z.enum(aiOperationalWriteTools);
export type AiOperationalWriteToolName = z.infer<typeof aiOperationalWriteToolSchema>;

export const aiOwnerOnlyWriteTools = [
  "update_service_price",
  "update_box",
  "update_workspace_settings",
] as const;
export const aiOwnerOnlyWriteToolSchema = z.enum(aiOwnerOnlyWriteTools);
export type AiOwnerOnlyWriteToolName = z.infer<typeof aiOwnerOnlyWriteToolSchema>;

export const aiWriteToolNames = [
  ...aiOperationalWriteTools,
  ...aiOwnerOnlyWriteTools,
] as const;
export const aiWriteToolNameSchema = z.enum(aiWriteToolNames);
export type AiWriteToolName = z.infer<typeof aiWriteToolNameSchema>;

export const aiAllToolNames = [
  ...aiReadToolNames,
  ...aiWriteToolNames,
  "prepare_whatsapp_draft",
  "software_help",
] as const;
export const aiToolNameSchema = z.enum(aiAllToolNames);
export type AiToolName = z.infer<typeof aiToolNameSchema>;

export const aiToolLabels: Record<string, string> = {
  read_today_summary: "Resumo de Hoje",
  read_agenda: "Agenda de boxes",
  read_quotes: "Orçamentos e propostas",
  read_clients: "Clientes e veículos",
  read_catalog: "Catálogo de serviços e boxes",
  read_returns: "Retornos e manutenção",
  read_deals: "Negociações no funil",
  read_workspace_profile: "Perfil da empresa",
  diagnose_weekly_open_slots: "Janelas livres da semana",
  diagnose_stale_quotes: "Orçamentos sem resposta (+3 dias)",
  create_contact: "Cadastrar cliente",
  link_vehicle: "Vincular veículo",
  create_studio_quote: "Criar orçamento",
  create_reservation: "Criar agendamento ou bloqueio",
  transition_reservation: "Atualizar agendamento",
  start_attendance: "Registrar chegada no box",
  advance_attendance: "Avançar atendimento em Hoje",
  update_maintenance_return: "Atualizar retorno de manutenção",
  create_deal: "Criar negociação",
  update_deal_stage: "Mover etapa da negociação",
  create_proposal_document: "Salvar proposta comercial",
  update_service_price: "Editar serviço e preço",
  update_box: "Editar box",
  update_workspace_settings: "Editar configurações do workspace",
  prepare_whatsapp_draft: "Preparar mensagem de WhatsApp",
  generate_image: "Gerar imagem",
  generate_video: "Gerar vídeo",
  software_help: "Ajuda sobre a Saints",
};

export const aiAuditActionKinds = ["read", "write", "whatsapp", "media", "help"] as const;
export const aiAuditActionKindSchema = z.enum(aiAuditActionKinds);
export type AiAuditActionKind = z.infer<typeof aiAuditActionKindSchema>;

export const aiAuditStatuses = [
  "pending_confirmation",
  "confirmed",
  "cancelled",
  "expired",
  "executed",
  "rejected",
  "failed",
] as const;
export const aiAuditStatusSchema = z.enum(aiAuditStatuses);
export type AiAuditStatus = z.infer<typeof aiAuditStatusSchema>;

export const aiAuditStatusLabels: Record<AiAuditStatus, string> = {
  pending_confirmation: "Aguardando confirmação",
  confirmed: "Confirmado e executado",
  cancelled: "Cancelado",
  expired: "Expirado",
  executed: "Executado",
  rejected: "Bloqueado",
  failed: "Falhou",
};

export const whatsappDraftKinds = [
  "quote_follow_up",
  "reservation_confirmation",
  "vehicle_ready",
  "maintenance_return",
  "general_contact",
] as const;
export const whatsappDraftKindSchema = z.enum(whatsappDraftKinds);
export type WhatsappDraftKind = z.infer<typeof whatsappDraftKindSchema>;

export const aiMediaKinds = ["image", "video"] as const;
export const aiMediaKindSchema = z.enum(aiMediaKinds);
export type AiMediaKind = z.infer<typeof aiMediaKindSchema>;

export const aiMediaAspectRatios = ["1:1", "4:5", "9:16", "16:9"] as const;
export const aiMediaAspectRatioSchema = z.enum(aiMediaAspectRatios);
export type AiMediaAspectRatio = z.infer<typeof aiMediaAspectRatioSchema>;

export const aiMediaProviderModes = ["live", "simulated"] as const;
export type AiMediaProviderMode = (typeof aiMediaProviderModes)[number];

export const AI_MEDIA_LIMIT_IMAGES_30D = 20;
export const AI_MEDIA_LIMIT_VIDEOS_30D = 5;
export const AI_PROPOSAL_TTL_MINUTES = 15;

export type AiChangeDiffItem = {
  field: string;
  label: string;
  before: string | null;
  after: string | null;
};

export type AiProposalSnapshot = {
  summary: string;
  entityLabel: string;
  changes: AiChangeDiffItem[];
  raw?: Record<string, unknown>;
};

export type AiProposal = {
  id: string;
  organization_id: string;
  tool_name: AiWriteToolName;
  tool_label: string;
  owner_only: boolean;
  status: AiAuditStatus;
  summary: string;
  before_snapshot: AiProposalSnapshot;
  after_snapshot: AiProposalSnapshot;
  changes: AiChangeDiffItem[];
  expires_at: string;
  created_at: string;
  decided_at: string | null;
  result_summary: string | null;
};

export type AiToolAuditRecord = {
  id: string;
  organization_id: string;
  actor_id: string;
  actor_role: AiWorkspaceRole;
  action_kind: AiAuditActionKind;
  tool_name: string;
  tool_label: string;
  status: AiAuditStatus;
  summary: string;
  before_snapshot: Record<string, unknown> | null;
  after_snapshot: Record<string, unknown> | null;
  result_summary: string | null;
  confirmed_by: string | null;
  expires_at: string | null;
  decided_at: string | null;
  created_at: string;
};

export type AiWhatsAppDraft = {
  auditId: string;
  kind: WhatsappDraftKind;
  recipientName: string;
  phone: string;
  message: string;
  whatsappUrl: string | null;
  contextLabel: string;
  notice: string;
};

export type AiMediaAsset = {
  id: string;
  organization_id: string;
  actor_id: string;
  kind: AiMediaKind;
  prompt: string;
  title: string;
  aspect_ratio: AiMediaAspectRatio;
  provider_mode: AiMediaProviderMode;
  provider_label: string;
  mime_type: string;
  data_uri: string;
  poster_uri: string | null;
  notice: string;
  saved_to_library: boolean;
  created_at: string;
};

export type AiMediaQuota = {
  windowDays: number;
  imagesUsed: number;
  imagesLimit: number;
  videosUsed: number;
  videosLimit: number;
  providerMode: AiMediaProviderMode | "strict_unconfigured";
  providerConfigured: boolean;
};

export type AiQuickAction = {
  id: string;
  label: string;
  description: string;
  category: AiToolCategory;
  prompt: string;
  ownerOnly?: boolean;
};

export type AiWorkspaceContextSummary = {
  organizationId: string;
  organizationName: string;
  segment: AiWorkspaceSegment;
  role: AiWorkspaceRole;
  roleLabel: string;
  timeZone: string;
  capabilities: {
    canRead: boolean;
    canWriteOperational: boolean;
    canWriteOwnerOnly: boolean;
    canGenerateMedia: boolean;
    canPrepareWhatsApp: boolean;
  };
  availableModules: Array<{ id: string; label: string; href: string }>;
  quickActions: AiQuickAction[];
  summaryCounts: {
    clients: number;
    services: number;
    boxes: number;
    openQuotesOrDeals: number;
    pendingReturns: number;
    todayReservations: number;
  };
};

export type AiWorkspaceBootstrap = {
  context: AiWorkspaceContextSummary;
  pendingProposals: AiProposal[];
  recentAudits: AiToolAuditRecord[];
  mediaLibrary: AiMediaAsset[];
  mediaQuota: AiMediaQuota;
  providerStatus: {
    chatEngine: "gemini_gateway" | "local_operations";
    mediaMode: AiMediaProviderMode | "strict_unconfigured";
    mediaNotice: string;
  };
};

export type AiReadDataCardAction = {
  label: string;
  tool: "prepare_whatsapp_draft";
  params: {
    kind: WhatsappDraftKind;
    quote_id?: string;
    contact_id?: string;
    query?: string;
  };
};

export type AiReadDataCard = {
  id: string;
  title: string;
  subtitle?: string;
  badge?: string;
  meta?: string[];
  href?: string;
  action?: AiReadDataCardAction;
};

export type AiAssistantTurnResponse = {
  kind: "answer" | "read_result" | "proposal" | "whatsapp_draft" | "help";
  answer: string;
  toolName: string | null;
  toolLabel: string | null;
  auditId: string | null;
  cards: AiReadDataCard[];
  proposal: AiProposal | null;
  whatsappDraft: AiWhatsAppDraft | null;
  navigationLinks: Array<{ label: string; href: string }>;
  engine: "operations" | "gemini_gateway" | "help_base";
  meta?: Record<string, unknown>;
};

export type AiProposalDecisionResult = {
  proposal: AiProposal;
  executed: boolean;
  resultSummary: string;
  affectedRecordId: string | null;
  affectedHref: string | null;
};

// --- Input validation schemas ---

const chatRequestSchema = z.strictObject({
  mode: z.literal("chat"),
  message: z.string().trim().min(1, "Digite uma mensagem para a Saints IA.").max(4000, "Use até 4.000 caracteres."),
  screen: aiScreenSchema.default("assistant"),
  prefer_llm: z.boolean().default(true),
});

const helpRequestSchema = z.strictObject({
  mode: z.literal("help"),
  question: z.string().trim().min(2, "Escreva sua dúvida sobre a Saints.").max(1000),
  screen: aiScreenSchema.default("assistant"),
});

const toolRequestSchema = z.strictObject({
  mode: z.literal("tool"),
  tool: aiToolNameSchema,
  params: z.record(z.string(), z.unknown()).default({}),
  screen: aiScreenSchema.default("assistant"),
});

export const aiAssistantRequestSchema = z.discriminatedUnion("mode", [
  chatRequestSchema,
  helpRequestSchema,
  toolRequestSchema,
]);
export type AiAssistantRequest = z.output<typeof aiAssistantRequestSchema>;
export type AiAssistantRequestInput = z.input<typeof aiAssistantRequestSchema>;

export const aiProposalDecisionSchema = z.strictObject({
  decision: z.enum(["confirm", "cancel"]),
});
export type AiProposalDecisionInput = z.infer<typeof aiProposalDecisionSchema>;

export const aiMediaGenerateSchema = z.strictObject({
  kind: aiMediaKindSchema,
  prompt: z
    .string()
    .trim()
    .min(4, "Descreva a imagem ou vídeo com pelo menos 4 caracteres.")
    .max(1200, "Use até 1.200 caracteres na descrição."),
  aspect_ratio: aiMediaAspectRatioSchema.default("1:1"),
  title: z.string().trim().max(120).optional(),
  require_provider: z.boolean().optional(),
});
export type AiMediaGenerateInput = z.input<typeof aiMediaGenerateSchema>;
export type AiMediaGenerateCommand = z.output<typeof aiMediaGenerateSchema>;

export const aiMediaPatchSchema = z.strictObject({
  saved_to_library: z.boolean(),
  title: z.string().trim().min(1).max(120).optional(),
});
export type AiMediaPatchInput = z.infer<typeof aiMediaPatchSchema>;

// --- Tool parameter schemas (used for both proposal & confirm validation) ---

export const aiUpdateServicePriceParamsSchema = z
  .strictObject({
    service_id: z.uuid().optional(),
    service_name: z.string().trim().min(1).max(90).optional(),
    new_name: z.string().trim().min(1).max(90).optional(),
    base_price_cents: z.int().min(0).max(999_999_999).optional(),
    duration_value: z.number().positive().multipleOf(0.01).optional(),
    duration_unit: z.enum(["hours", "days"]).optional(),
    active: z.boolean().optional(),
  })
  .refine(
    value => Boolean(value.service_id || value.service_name),
    { message: "Informe o serviço que deseja atualizar." },
  )
  .refine(
    value =>
      value.new_name !== undefined ||
      value.base_price_cents !== undefined ||
      value.duration_value !== undefined ||
      value.duration_unit !== undefined ||
      value.active !== undefined,
    { message: "Informe ao menos um campo para alterar no serviço." },
  );

export const aiUpdateBoxParamsSchema = z
  .strictObject({
    box_id: z.uuid().optional(),
    box_name: z.string().trim().min(1).max(90).optional(),
    new_name: z.string().trim().min(1).max(90).optional(),
    description: z.string().trim().max(400).optional(),
    display_order: z.int().min(0).max(9999).optional(),
    active: z.boolean().optional(),
  })
  .refine(
    value => Boolean(value.box_id || value.box_name),
    { message: "Informe o box que deseja cadastrar ou atualizar." },
  );

export const aiUpdateWorkspaceSettingsParamsSchema = z
  .strictObject({
    business_name: z.string().trim().min(2).max(100).optional(),
    hours: z.string().trim().max(300).optional(),
    services: z.string().trim().max(2000).optional(),
    payment: z.string().trim().max(500).optional(),
    location: z.string().trim().max(300).optional(),
    scheduling: z.string().trim().max(400).optional(),
    whatsapp_number: z.string().trim().max(40).optional(),
    whatsapp_message: z.string().trim().max(240).optional(),
  })
  .refine(
    value => Object.values(value).some(item => item !== undefined),
    { message: "Informe ao menos uma configuração para atualizar." },
  );

export const aiCreateContactParamsSchema = z.strictObject({
  name: z.string().trim().min(2).max(90),
  phone: z.string().trim().max(40).default(""),
  email: z.string().trim().max(120).default(""),
  company: z.string().trim().max(90).default(""),
  customer: z.boolean().default(true),
});

export const aiLinkVehicleParamsSchema = z.strictObject({
  contact_id: z.uuid(),
  brand: z.string().trim().min(1).max(60),
  model: z.string().trim().min(1).max(60),
  identifier: z.string().trim().min(3).max(20),
  color: z.string().trim().max(40).default(""),
  year: z.int().min(1900).max(2100).nullable().optional(),
  notes: z.string().trim().max(500).default(""),
});

export const aiCreateStudioQuoteParamsSchema = z.strictObject({
  contact_id: z.uuid(),
  asset_id: z.uuid(),
  title: z.string().trim().min(2).max(120),
  expires_on: z.iso.date(),
  lines: z
    .array(
      z.strictObject({
        service: z.uuid(),
        quantity: z.int().min(1).max(99).default(1),
        unit_cents: z.int().min(0).max(999_999_999),
        description: z.string().trim().max(300).default(""),
      }),
    )
    .min(1)
    .max(20),
});

export const aiCreateReservationParamsSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("reservation"),
    resource_id: z.uuid(),
    starts_at: z.iso.datetime({ offset: true }),
    ends_at: z.iso.datetime({ offset: true }),
    contact_id: z.uuid(),
    asset_id: z.uuid(),
    service_id: z.uuid(),
    quote_document_id: z.uuid().nullable().optional(),
    service_description: z.string().trim().min(1).max(1200),
    operational_notes: z.string().trim().max(1200).default(""),
    initial_status: z.enum(["pending_confirmation", "confirmed"]).default("pending_confirmation"),
  }),
  z.strictObject({
    kind: z.literal("block"),
    resource_id: z.uuid(),
    starts_at: z.iso.datetime({ offset: true }),
    ends_at: z.iso.datetime({ offset: true }),
    block_reason: z.string().trim().min(1).max(400),
    operational_notes: z.string().trim().max(1200).default(""),
  }),
]);

export const aiTransitionReservationParamsSchema = z.strictObject({
  reservation_id: z.uuid(),
  action: z.enum(["confirm", "reschedule", "no_show", "cancel", "complete", "update_details"]),
  expected_revision: z.int().positive().max(2_147_483_646),
  resource_id: z.uuid().optional(),
  starts_at: z.iso.datetime({ offset: true }).optional(),
  ends_at: z.iso.datetime({ offset: true }).optional(),
  service_description: z.string().trim().min(1).max(1200).optional(),
  operational_notes: z.string().trim().max(1200).optional(),
  block_reason: z.string().trim().min(1).max(400).optional(),
  note: z.string().trim().max(400).default(""),
});

export const aiStartAttendanceParamsSchema = z.strictObject({
  reservation_id: z.uuid(),
});

export const aiAdvanceAttendanceParamsSchema = z
  .strictObject({
    attendance_id: z.uuid(),
    expected_revision: z.int().positive().max(2_147_483_646),
    next_stage: z.enum(["in_progress", "ready", "delivered"]),
    next_maintenance_on: z.iso.date().nullable().optional(),
    skip_maintenance_reason: z.string().trim().max(400).nullable().optional(),
  })
  .refine(
    value =>
      value.next_stage !== "delivered" ||
      Boolean(value.next_maintenance_on) ||
      Boolean(value.skip_maintenance_reason?.trim()),
    {
      message: "Informe a data da próxima manutenção ou registre uma justificativa explícita para concluir a entrega.",
    },
  );

export const aiUpdateReturnParamsSchema = z.strictObject({
  return_id: z.uuid(),
  expected_revision: z.int().positive().max(2_147_483_646),
  action: z.enum(["mark_contacted", "complete"]),
  generated_reservation: z.boolean().default(false),
  generated_reservation_id: z.uuid().nullable().optional(),
  notes: z.string().trim().max(800).optional(),
});

export const aiCreateDealParamsSchema = z.strictObject({
  funnel: z.uuid().optional(),
  contact_id: z.uuid(),
  title: z.string().trim().min(2).max(120),
  stage: z.string().trim().min(1).max(60).optional(),
  amount_cents: z.int().min(0).max(999_999_999).nullable().optional(),
  next_contact: z.iso.date().nullable().optional(),
  next_action: z.string().trim().max(200).default(""),
  notes: z.string().trim().max(1000).default(""),
});

export const aiUpdateDealStageParamsSchema = z.strictObject({
  deal_id: z.uuid(),
  expected_revision: z.int().positive().max(2_147_483_646),
  stage: z.string().trim().min(1).max(60),
});

export const aiCreateProposalDocumentParamsSchema = z.strictObject({
  contact_id: z.uuid().nullable().optional(),
  deal_id: z.uuid().nullable().optional(),
  kind: z.enum(["proposal", "quote"]).default("proposal"),
  title: z.string().trim().min(2).max(120),
  client_name: z.string().trim().min(1).max(90),
  scope: z.string().trim().min(2).max(1200),
  items: z.string().trim().min(2).max(1200),
  terms: z.string().trim().min(2).max(1200),
  amount_cents: z.int().min(0).max(999_999_999),
  discount_cents: z.int().min(0).max(999_999_999).default(0),
  expires_on: z.iso.date(),
});

export const aiWhatsAppDraftParamsSchema = z.strictObject({
  kind: whatsappDraftKindSchema.default("general_contact"),
  contact_id: z.uuid().optional(),
  quote_id: z.uuid().optional(),
  reservation_id: z.uuid().optional(),
  return_id: z.uuid().optional(),
  query: z.string().trim().max(120).optional(),
  custom_note: z.string().trim().max(400).optional(),
});

export const aiDiagnoseWeeklyOpenSlotsParamsSchema = z.strictObject({
  date: z.iso.date().optional(),
  include_sunday: z.boolean().default(false),
  min_slot_minutes: z.int().min(30).max(480).default(60),
});

export const aiDiagnoseStaleQuotesParamsSchema = z.strictObject({
  min_days: z.int().min(1).max(90).default(3),
});

// --- RBAC & formatting helpers ---

const ownerOnlySet = new Set<string>(aiOwnerOnlyWriteTools);
const operationalWriteSet = new Set<string>(aiOperationalWriteTools);
const readSet = new Set<string>(aiReadToolNames);

export function isOwnerOnlyAiTool(toolName: string): toolName is AiOwnerOnlyWriteToolName {
  return ownerOnlySet.has(toolName);
}

export function isWriteAiTool(toolName: string): toolName is AiWriteToolName {
  return ownerOnlySet.has(toolName) || operationalWriteSet.has(toolName);
}

export function canUseAiTool(role: AiWorkspaceRole, toolName: string): boolean {
  if (toolName === "software_help" || readSet.has(toolName)) {
    return true;
  }
  if (role === "viewer") {
    return false;
  }
  if (toolName === "prepare_whatsapp_draft" || toolName === "generate_image" || toolName === "generate_video") {
    return role === "owner" || role === "admin" || role === "member";
  }
  if (ownerOnlySet.has(toolName)) {
    return role === "owner";
  }
  if (operationalWriteSet.has(toolName)) {
    return role === "owner" || role === "admin" || role === "member";
  }
  return false;
}

const currencyPtBr = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

export function formatCentsPtBr(cents: number): string {
  return currencyPtBr.format(cents / 100);
}

export function buildAiWhatsAppUrl(phone: string | null | undefined, message: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) return null;
  const normalized = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
  const trimmed = message.trim();
  return trimmed
    ? `https://wa.me/${normalized}?text=${encodeURIComponent(trimmed)}`
    : `https://wa.me/${normalized}`;
}
