import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "@/lib/validation.mjs";
import { siteOrigin } from "@/config/site";
import { ApiError, parse } from "@/server/core/api";
import { minuteLimit } from "@/server/core/rate-limit";
import { listOrganizations, organizationAccess } from "@/server/modules/organizations/access";
import { readActiveCatalog, readCatalogSettings, writeCatalogSettings } from "@/server/modules/organizations/catalog";
import { readBusinessProfile } from "@/server/modules/organizations/business-profile";
import {
  createAgendaReservation,
  readAgendaBoard,
  readAgendaReservation,
  transitionAgendaReservation,
} from "@/server/modules/agenda/reservations";
import {
  advanceServiceAttendance,
  readStudioMaintenanceReturns,
  readStudioTodayBoard,
  startServiceAttendance,
  updateMaintenanceReturn,
} from "@/server/modules/operations/studio-today";
import { readStudioQuotes } from "@/server/modules/crm/studio-quotes";
import { commercialListing, executeCommercial } from "@/server/modules/crm/commercial";
import { geminiTransport } from "@/server/modules/assistant/gemini-gateway";
import { mediaProviderStatus, readOrgMediaLibrary } from "@/server/modules/assistant/media-provider";
import { businessProfileInput, emptyBusinessProfile } from "@/features/workspace/business-profile";
import { serviceDuration, type StudioBox, type StudioService } from "@/features/workspace/catalog-contract";
import { workspacePath } from "@/features/workspace/command-catalog";
import { workspaceDate, workspaceTimeZone, addCalendarDays } from "@/features/crm/follow-ups";
import { agendaUrl, agendaWeekBounds, formatSlotTimeRange, reservationStatusLabels } from "@/features/agenda/agenda-contract";
import { studioQuoteUrl, type StudioQuoteRow } from "@/features/commercial/studio-quote-contract";
import { computeWeeklyOpenSlots, filterStaleSentQuotes } from "@/features/assistant/ai-diagnostics";
import {
  attendanceStageLabels,
  defaultReturnWhatsAppMessage,
  formatYmdPtBr,
  maintenanceReturnStatusLabels,
} from "@/features/operations/studio-today-contract";
import {
  AI_PROPOSAL_TTL_MINUTES,
  aiAdvanceAttendanceParamsSchema,
  aiAssistantRequestSchema,
  aiCreateContactParamsSchema,
  aiCreateDealParamsSchema,
  aiCreateProposalDocumentParamsSchema,
  aiCreateReservationParamsSchema,
  aiCreateStudioQuoteParamsSchema,
  aiDiagnoseStaleQuotesParamsSchema,
  aiDiagnoseWeeklyOpenSlotsParamsSchema,
  aiLinkVehicleParamsSchema,
  aiProposalDecisionSchema,
  aiRoleLabels,
  aiStartAttendanceParamsSchema,
  aiToolLabels,
  aiTransitionReservationParamsSchema,
  aiUpdateBoxParamsSchema,
  aiUpdateDealStageParamsSchema,
  aiUpdateReturnParamsSchema,
  aiUpdateServicePriceParamsSchema,
  aiUpdateWorkspaceSettingsParamsSchema,
  aiWhatsAppDraftParamsSchema,
  buildAiWhatsAppUrl,
  canUseAiTool,
  formatCentsPtBr,
  isOwnerOnlyAiTool,
  isWriteAiTool,
  type AiAssistantTurnResponse,
  type AiAuditActionKind,
  type AiAuditStatus,
  type AiChangeDiffItem,
  type AiProposal,
  type AiProposalDecisionResult,
  type AiProposalSnapshot,
  type AiQuickAction,
  type AiReadDataCard,
  type AiReadToolName,
  type AiScreen,
  type AiToolAuditRecord,
  type AiWhatsAppDraft,
  type AiWorkspaceBootstrap,
  type AiWorkspaceContextSummary,
  type AiWorkspaceRole,
  type AiWorkspaceSegment,
  type AiWriteToolName,
  type WhatsappDraftKind,
} from "@/features/assistant/ai-operations-contract";

const limitAssistantRead = minuteLimit(120);
const limitAssistantWrite = minuteLimit(45);
const inFlightProposals = new Set<string>();

type DataClient = Awaited<ReturnType<typeof organizationAccess>>["client"];

type ResolvedAccess = {
  client: DataClient;
  organizationId: string;
  organizationName: string;
  userId: string;
  role: AiWorkspaceRole;
  segment: AiWorkspaceSegment;
  timeZone: string;
};

type RawAuditRow = {
  id: string;
  organization_id: string;
  actor_id: string;
  actor_role: AiWorkspaceRole;
  action_kind: AiAuditActionKind;
  tool_name: string;
  status: AiAuditStatus;
  summary: string;
  payload: Record<string, unknown>;
  before_snapshot: Record<string, unknown> | null;
  after_snapshot: Record<string, unknown> | null;
  result_summary: string | null;
  owner_only: boolean;
  confirmed_by: string | null;
  expires_at: string | null;
  decided_at: string | null;
  created_at: string;
};

const auditColumns =
  "id,organization_id,actor_id,actor_role,action_kind,tool_name,status,summary,payload,before_snapshot,after_snapshot,result_summary,owner_only,confirmed_by,expires_at,decided_at,created_at";

function verifiedAudit<T>({ data, error }: { data: T; error: { code?: string } | null }): T {
  if (!error) return data;
  if (error.code === "42501") throw new ApiError("forbidden");
  if (error.code === "P0002" || error.code === "23503") throw new ApiError("not_found");
  if (error.code && ["23514", "22P02", "23502"].includes(error.code)) throw new ApiError("invalid");
  throw new ApiError("unavailable");
}

function normalizeText(value: string): string {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

function toolLabel(toolName: string): string {
  return aiToolLabels[toolName] ?? toolName;
}

async function resolveAssistantAccess(org: string, mode: "read" | "write"): Promise<ResolvedAccess> {
  const access = await organizationAccess(org, mode, true);
  const spaces = await listOrganizations();
  const space = spaces.find(entry => entry.id === access.organizationId);
  if (!space) throw new ApiError("not_found");
  const segment: AiWorkspaceSegment =
    access.segment === "estetica_automotiva" ? "estetica_automotiva" : "geral";
  return {
    client: access.client,
    organizationId: access.organizationId,
    organizationName: space.name,
    userId: access.userId,
    role: space.role,
    segment,
    timeZone: space.timeZone ?? workspaceTimeZone,
  };
}

function buildAvailableModules(access: ResolvedAccess): Array<{ id: string; label: string; href: string }> {
  const org = access.organizationId;
  if (access.segment === "estetica_automotiva") {
    const items = [
      { id: "today", label: "Hoje", href: workspacePath("/app", org) },
      { id: "agenda", label: "Agenda", href: workspacePath("/app/agenda", org) },
      { id: "quotes", label: "Orçamentos", href: workspacePath("/app/sales/proposals?mode=quotes", org) },
      { id: "clients", label: "Clientes e veículos", href: workspacePath("/app/sales/contacts", org) },
      { id: "assistant", label: "Saints IA", href: workspacePath("/app/assistant", org) },
    ];
    if (access.role === "owner") {
      items.push({ id: "settings", label: "Configurações", href: workspacePath("/app/settings/workspace", org) });
    }
    return items;
  }
  const items = [
    { id: "today", label: "Hoje", href: workspacePath("/app", org) },
    { id: "sales", label: "Funil", href: workspacePath("/app/sales/opportunities", org) },
    { id: "quotes", label: "Propostas", href: workspacePath("/app/sales/proposals", org) },
    { id: "clients", label: "Clientes", href: workspacePath("/app/sales/contacts", org) },
    { id: "assistant", label: "Saints IA", href: workspacePath("/app/assistant", org) },
  ];
  if (access.role === "owner" || access.role === "admin") {
    items.push({ id: "settings", label: "Minha Empresa", href: workspacePath("/app/settings/workspace", org) });
  }
  return items;
}

function buildQuickActions(access: ResolvedAccess): AiQuickAction[] {
  const actions: AiQuickAction[] =
    access.segment === "estetica_automotiva"
      ? [
          {
            id: "studio-today",
            label: "Resumo de Hoje",
            description: "Carros nos boxes, entregas e retornos pendentes",
            category: "read",
            prompt: "Quais carros estão nos boxes hoje e o que precisa de atenção?",
          },
          {
            id: "studio-weekly-slots",
            label: "Onde tenho janela livre esta semana?",
            description: "Analisar boxes ativos e horários abertos da semana",
            category: "read",
            prompt: "Onde tenho janela livre esta semana?",
          },
          {
            id: "studio-stale-quotes",
            label: "Orçamentos sem resposta há +3 dias",
            description: "Listar orçamentos enviados parados com rascunho de WhatsApp",
            category: "read",
            prompt: "Orçamentos sem resposta há +3 dias",
          },
          {
            id: "studio-quotes",
            label: "Orçamentos abertos",
            description: "Ver status de orçamentos enviados e aprovados",
            category: "read",
            prompt: "Mostre os orçamentos recentes do estúdio.",
          },
          {
            id: "studio-returns",
            label: "Retornos de manutenção",
            description: "Consultar clientes com retorno vencido ou próximo",
            category: "read",
            prompt: "Quais clientes têm retorno de manutenção pendente?",
          },
          {
            id: "studio-catalog",
            label: "Serviços e preços",
            description: "Listar serviços ativos, duração e tabela de valores",
            category: "read",
            prompt: "Liste os serviços e preços atuais do catálogo.",
          },
        ]
      : [
          {
            id: "general-today",
            label: "Resumo do workspace",
            description: "Negociações abertas, propostas e retornos",
            category: "read",
            prompt: "Faça um resumo operacional de hoje neste workspace.",
          },
          {
            id: "general-deals",
            label: "Negociações no funil",
            description: "Ver oportunidades ativas e próximas etapas",
            category: "read",
            prompt: "Mostre as negociações abertas no funil.",
          },
          {
            id: "general-proposals",
            label: "Propostas recentes",
            description: "Consultar propostas e orçamentos salvos",
            category: "read",
            prompt: "Mostre as propostas comerciais recentes.",
          },
          {
            id: "general-profile",
            label: "Perfil da empresa",
            description: "Consultar horários, serviços e dados configurados",
            category: "read",
            prompt: "Mostre as configurações atuais do perfil da empresa.",
          },
        ];

  if (canUseAiTool(access.role, "prepare_whatsapp_draft")) {
    actions.push({
      id: "whatsapp-draft",
      label: "Preparar WhatsApp",
      description: "Montar mensagem pronta para revisar antes de enviar",
      category: "whatsapp",
      prompt:
        access.segment === "estetica_automotiva"
          ? "Prepare uma mensagem de WhatsApp de retorno de manutenção para o próximo cliente."
          : "Prepare uma mensagem de WhatsApp de acompanhamento para o próximo cliente.",
    });
  }

  if (access.role === "owner") {
    actions.push(
      access.segment === "estetica_automotiva"
        ? {
            id: "owner-price",
            label: "Ajustar preço de serviço",
            description: "Criar proposta de alteração de preço com confirmação humana",
            category: "write_owner_only",
            prompt: "Atualize o preço de um serviço do catálogo (me mostre o antes e depois antes de salvar).",
            ownerOnly: true,
          }
        : {
            id: "owner-settings",
            label: "Atualizar perfil da empresa",
            description: "Propor ajuste de horários ou serviços com confirmação",
            category: "write_owner_only",
            prompt: "Quero atualizar o horário de funcionamento do perfil da empresa.",
            ownerOnly: true,
          },
    );
  }

  actions.push({
    id: "software-help",
    label: "Como usar a Saints",
    description: "Tirar dúvidas sobre rotas, permissões e fluxos",
    category: "help",
    prompt:
      access.segment === "estetica_automotiva"
        ? "Como funciona o fluxo de orçamento até a entrega e retorno de manutenção?"
        : "Como organizar clientes, negociações e propostas na Saints?",
  });

  return actions;
}

function toAuditRecord(row: RawAuditRow): AiToolAuditRecord {
  return {
    id: row.id,
    organization_id: row.organization_id,
    actor_id: row.actor_id,
    actor_role: row.actor_role,
    action_kind: row.action_kind,
    tool_name: row.tool_name,
    tool_label: toolLabel(row.tool_name),
    status: row.status,
    summary: row.summary,
    before_snapshot: row.before_snapshot,
    after_snapshot: row.after_snapshot,
    result_summary: row.result_summary,
    confirmed_by: row.confirmed_by,
    expires_at: row.expires_at,
    decided_at: row.decided_at,
    created_at: row.created_at,
  };
}

function extractSnapshot(value: Record<string, unknown> | null, fallbackSummary: string): AiProposalSnapshot {
  if (value && typeof value.summary === "string" && typeof value.entityLabel === "string" && Array.isArray(value.changes)) {
    return value as unknown as AiProposalSnapshot;
  }
  return {
    summary: fallbackSummary,
    entityLabel: "Registro",
    changes: [],
    raw: value ?? undefined,
  };
}

function toProposal(row: RawAuditRow): AiProposal {
  const beforeSnap = extractSnapshot(row.before_snapshot, "Estado anterior");
  const afterSnap = extractSnapshot(row.after_snapshot, row.summary);
  const changes = afterSnap.changes.length ? afterSnap.changes : beforeSnap.changes;
  return {
    id: row.id,
    organization_id: row.organization_id,
    tool_name: row.tool_name as AiWriteToolName,
    tool_label: toolLabel(row.tool_name),
    owner_only: Boolean(row.owner_only),
    status: row.status,
    summary: row.summary,
    before_snapshot: beforeSnap,
    after_snapshot: afterSnap,
    changes,
    expires_at: row.expires_at ?? new Date(Date.now() + AI_PROPOSAL_TTL_MINUTES * 60_000).toISOString(),
    created_at: row.created_at,
    decided_at: row.decided_at,
    result_summary: row.result_summary,
  };
}

async function insertAuditRow(
  access: ResolvedAccess,
  entry: {
    action_kind: AiAuditActionKind;
    tool_name: string;
    status: AiAuditStatus;
    summary: string;
    payload?: Record<string, unknown>;
    before_snapshot?: Record<string, unknown> | null;
    after_snapshot?: Record<string, unknown> | null;
    result_summary?: string | null;
    owner_only?: boolean;
    expires_at?: string | null;
  },
): Promise<RawAuditRow> {
  const res = await access.client
    .from("organization_ai_tool_audits")
    .insert({
      organization_id: access.organizationId,
      actor_id: access.userId,
      actor_role: access.role,
      action_kind: entry.action_kind,
      tool_name: entry.tool_name,
      status: entry.status,
      summary: entry.summary.slice(0, 600),
      payload: entry.payload ?? {},
      before_snapshot: entry.before_snapshot ?? null,
      after_snapshot: entry.after_snapshot ?? null,
      result_summary: entry.result_summary ? entry.result_summary.slice(0, 800) : null,
      owner_only: Boolean(entry.owner_only),
      expires_at: entry.expires_at ?? null,
    })
    .select(auditColumns)
    .single()
    .overrideTypes<RawAuditRow, { merge: false }>();
  const row = verifiedAudit(res);
  if (!row) throw new ApiError("unavailable");
  return row;
}

async function logNonBlockingAudit(
  access: ResolvedAccess,
  entry: Parameters<typeof insertAuditRow>[1],
): Promise<string | null> {
  try {
    const row = await insertAuditRow(access, entry);
    return row.id;
  } catch {
    return null;
  }
}

// --- Software help base (segment-aware, zero external dependency) ---

type HelpEntry = {
  keywords: string[];
  segments?: AiWorkspaceSegment[];
  answer: (access: ResolvedAccess) => string;
  links: (org: string) => Array<{ label: string; href: string }>;
};

const HELP_ENTRIES: HelpEntry[] = [
  {
    keywords: ["permissao", "permissoes", "papel", "recepcao", "dono", "owner", "member", "viewer", "preco", "acesso"],
    answer: access =>
      access.segment === "estetica_automotiva"
        ? "Na Saints para estética automotiva, o **Dono** pode ler dados, executar toda a operação, editar preços/durações de serviços, gerenciar boxes e alterar configurações do estúdio. A **Recepção / equipe** opera clientes, veículos, orçamentos, agenda, Hoje, retornos, WhatsApp e mídia IA, mas não pode alterar preços, boxes nem configurações do estúdio. O papel **Consulta** tem acesso somente leitura e ajuda."
        : "Na Saints, o **Dono** gerencia configurações do workspace e aprova alterações sensíveis. A **equipe** opera clientes, negociações, propostas, retornos, rascunhos de WhatsApp e geração de mídia. O papel **Consulta** tem acesso somente leitura e ajuda.",
    links: org => [{ label: "Configurações", href: workspacePath("/app/settings/workspace", org) }],
  },
  {
    keywords: ["orcamento", "orcamentos", "aprovacao", "link", "proposta", "propostas", "enviar"],
    answer: access =>
      access.segment === "estetica_automotiva"
        ? "Em **Orçamentos**, selecione o cliente, o veículo e os serviços do catálogo. Ao salvar, você pode gerar o link público de aprovação para enviar ao cliente no WhatsApp. Assim que o cliente aprovar, o orçamento fica pronto para gerar uma reserva de box na **Agenda**."
        : "Em **Propostas**, você cria versões revisáveis de propostas ou orçamentos vinculados a uma negociação ou contato, com escopo, itens, condições e validade. O rascunho de WhatsApp ajuda a enviar os detalhes após revisão humana.",
    links: org => [
      { label: "Abrir Orçamentos e Propostas", href: workspacePath("/app/sales/proposals", org) },
    ],
  },
  {
    keywords: ["agenda", "box", "boxes", "agendamento", "remarcar", "bloqueio", "horario", "conflito"],
    segments: ["estetica_automotiva"],
    answer: () =>
      "A **Agenda** organiza os agendamentos por box em visão diária ou semanal, impedindo conflitos de horário no mesmo box. Você pode criar reservas a partir de orçamentos aprovados, bloquear um box para manutenção interna, confirmar presença ou remarcar mantendo histórico completo.",
    links: org => [{ label: "Abrir Agenda", href: workspacePath("/app/agenda", org) }],
  },
  {
    keywords: ["hoje", "chegada", "execucao", "pronto", "entrega", "entregar", "manutencao", "retorno", "retornos"],
    segments: ["estetica_automotiva"],
    answer: () =>
      "Na tela **Hoje**, cada reserva confirmada segue o fluxo **Chegada → Em execução → Pronto para entrega → Entregue**. Na entrega, a Saints exige a data da próxima manutenção ou uma justificativa explícita, criando automaticamente o lembrete na fila de **Retornos**.",
    links: org => [{ label: "Abrir Hoje", href: workspacePath("/app", org) }],
  },
  {
    keywords: ["whatsapp", "mensagem", "rascunho", "contato", "enviar"],
    answer: () =>
      "A Saints IA monta rascunhos de WhatsApp em português usando os dados reais do workspace ativo (cliente, serviço, veículo, horário ou retorno) e gera um link `wa.me` editável. Nenhuma mensagem é enviada automaticamente sem a sua revisão e clique.",
    links: org => [{ label: "Saints IA", href: workspacePath("/app/assistant", org) }],
  },
  {
    keywords: ["imagem", "video", "midia", "foto", "arte", "criativo", "campanha"],
    answer: () =>
      "Na aba **Mídia IA**, você pode gerar artes (imagens) e pré-visualizações de vídeo em formatos `1:1`, `4:5`, `9:16` e `16:9` dentro da cota mensal do workspace e salvar os resultados na biblioteca da empresa.",
    links: org => [{ label: "Saints IA", href: workspacePath("/app/assistant", org) }],
  },
  {
    keywords: ["confirmacao", "proposta de alteracao", "gravar", "seguranca", "auditoria", "alterar"],
    answer: () =>
      "Toda alteração solicitada à Saints IA passa por **confirmação humana em 2 etapas**: primeiro a IA valida suas permissões e mostra o resumo de **antes e depois** com validade de 15 minutos; somente depois do seu clique em **Confirmar alteração** os dados são gravados e registrados no histórico de auditoria.",
    links: org => [{ label: "Saints IA", href: workspacePath("/app/assistant", org) }],
  },
  {
    keywords: ["funil", "negociacao", "negociacoes", "oportunidade", "lead", "crm", "pagina expressa"],
    answer: access =>
      access.segment === "estetica_automotiva"
        ? "No workspace de estética automotiva, o fluxo principal concentra **Hoje**, **Agenda**, **Orçamentos**, **Clientes e veículos** e **Configurações**. A Saints IA pode consultar qualquer uma dessas áreas e propor ações com confirmação."
        : "No workspace geral, use **Funil** para gerenciar negociações por etapa, **Propostas** para documentos comerciais, **Clientes** para contatos e **Minha Empresa** para configurar o perfil e a Página Expressa.",
    links: org => [
      { label: "Abrir Funil", href: workspacePath("/app/sales/opportunities", org) },
      { label: "Minha Empresa", href: workspacePath("/app/settings/workspace", org) },
    ],
  },
];

async function runSoftwareHelp(access: ResolvedAccess, question: string): Promise<AiAssistantTurnResponse> {
  const normalized = normalizeText(question);
  const tokens = new Set(normalized.match(/[a-z0-9]{3,}/g) ?? []);
  let bestEntry: HelpEntry | null = null;
  let bestScore = 0;

  for (const entry of HELP_ENTRIES) {
    if (entry.segments && !entry.segments.includes(access.segment)) continue;
    const score = entry.keywords.reduce(
      (sum, keyword) => sum + (tokens.has(keyword) || normalized.includes(keyword) ? 1 : 0),
      0,
    );
    if (score > bestScore) {
      bestScore = score;
      bestEntry = entry;
    }
  }

  const answer = bestEntry
    ? bestEntry.answer(access)
    : access.segment === "estetica_automotiva"
      ? `Posso ajudar com dúvidas sobre **Hoje**, **Agenda de boxes**, **Orçamentos**, **Clientes e veículos**, **Retornos de manutenção**, **Catálogo de serviços**, **Permissões** (Dono vs Recepção), **WhatsApp** e **Mídia IA** no estúdio **${access.organizationName}**.`
      : `Posso ajudar com dúvidas sobre **Funil e negociações**, **Propostas**, **Clientes**, **Retornos**, **Perfil da empresa**, **WhatsApp** e **Mídia IA** no workspace **${access.organizationName}**.`;

  const navigationLinks = bestEntry
    ? bestEntry.links(access.organizationId)
    : buildAvailableModules(access).slice(0, 3).map(item => ({ label: item.label, href: item.href }));

  const auditId = await logNonBlockingAudit(access, {
    action_kind: "help",
    tool_name: "software_help",
    status: "executed",
    summary: `Ajuda sobre a Saints: ${question.slice(0, 120)}`,
    result_summary: answer.slice(0, 240),
  });

  return {
    kind: "help",
    answer,
    toolName: "software_help",
    toolLabel: toolLabel("software_help"),
    auditId,
    cards: [],
    proposal: null,
    whatsappDraft: null,
    navigationLinks,
    engine: "help_base",
  };
}

// --- Read Tools (org-scoped, any segment) ---

async function executeReadTool(
  access: ResolvedAccess,
  toolName: AiReadToolName,
  params: Record<string, unknown>,
): Promise<AiAssistantTurnResponse> {
  const org = access.organizationId;
  const query = typeof params.query === "string" ? params.query.trim() : "";
  const date = typeof params.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : undefined;

  let answer = "";
  let cards: AiReadDataCard[] = [];
  let navigationLinks: Array<{ label: string; href: string }> = [];

  if (toolName === "read_today_summary") {
    if (access.segment === "estetica_automotiva") {
      const today = await readStudioTodayBoard(org, date ? { date } : {});
      const s = today.summary;
      const entries = today.boxes.flatMap(box => box.entries);
      answer = `Resumo de **${formatYmdPtBr(today.date)}** em **${access.organizationName}**: ${s.vehiclesInBoxes} veículo(s) nos boxes (${s.awaitingArrival} aguardando chegada, ${s.arrived} no pátio, ${s.inProgress} em execução, ${s.readyForDelivery} pronto(s) para entrega), ${s.delivered} entregue(s), ${s.pendingConfirmation} reserva(s) aguardando confirmação e ${s.pendingReturns} retorno(s) de manutenção aberto(s).`;
      cards = entries.slice(0, 8).map(entry => ({
        id: entry.reservation_id,
        title: `${entry.vehicle_brand} ${entry.vehicle_model} · ${entry.vehicle_plate}`.trim(),
        subtitle: `${entry.contact_name} — ${entry.service_name}`,
        badge: entry.attendance ? attendanceStageLabels[entry.attendance.stage] : "Aguardando chegada",
        meta: [entry.resource_name, formatSlotTimeRange(entry.starts_at, entry.ends_at, today.timeZone)],
        href: workspacePath("/app", org),
      }));
      navigationLinks = [
        { label: "Abrir Hoje", href: workspacePath("/app", org) },
        { label: "Abrir Agenda", href: workspacePath("/app/agenda", org) },
      ];
    } else {
      const [deals, followUps] = await Promise.all([
        commercialListing(org, { view: "opportunities", page: 1 }).catch(() => ({ rows: [] })),
        commercialListing(org, { view: "follow-ups", page: 1 }).catch(() => ({ rows: [] })),
      ]);
      const dealRows = (deals.rows ?? []) as Array<{ id: string; title: string; contact?: string; stage?: string; amount_cents?: number | null }>;
      const followRows = (followUps.rows ?? []) as Array<{ id: string; name: string; next_contact?: string | null }>;
      answer = `Resumo de hoje em **${access.organizationName}**: ${dealRows.length} negociação(ões) ativa(s) no funil e ${followRows.length} contato(s) na fila de retornos.`;
      cards = dealRows.slice(0, 6).map(deal => ({
        id: deal.id,
        title: deal.title,
        subtitle: deal.contact ?? "Contato",
        badge: deal.stage ?? "Ativa",
        meta: deal.amount_cents != null ? [formatCentsPtBr(deal.amount_cents)] : [],
        href: workspacePath("/app/sales/opportunities", org),
      }));
      navigationLinks = [
        { label: "Abrir Funil", href: workspacePath("/app/sales/opportunities", org) },
        { label: "Abrir Propostas", href: workspacePath("/app/sales/proposals", org) },
      ];
    }
  } else if (toolName === "read_agenda") {
    if (access.segment !== "estetica_automotiva") {
      return executeReadTool(access, "read_returns", params);
    }
    const view = params.view === "week" ? "week" : "day";
    const board = await readAgendaBoard(org, { view, ...(date ? { date } : {}) });
    answer =
      board.reservations.length > 0
        ? `Encontrei **${board.reservations.length}** registro(s) na agenda de **${access.organizationName}** (${formatYmdPtBr(board.rangeStart)}${board.rangeEnd !== board.rangeStart ? ` a ${formatYmdPtBr(board.rangeEnd)}` : ""}) em ${board.resources.length} box(es) ativo(s).`
        : `Não há reservas ou bloqueios na agenda de **${access.organizationName}** para ${formatYmdPtBr(board.rangeStart)}.`;
    cards = board.reservations.slice(0, 10).map(res => ({
      id: res.id,
      title:
        res.kind === "block"
          ? `Bloqueio · ${res.block_reason || res.resource_name}`
          : `${res.contact_name ?? "Cliente"} · ${res.vehicle_brand ?? ""} ${res.vehicle_model ?? ""}`.trim(),
      subtitle: res.kind === "block" ? res.resource_name : res.service_name ?? res.service_description,
      badge: reservationStatusLabels[res.status],
      meta: [res.resource_name, formatSlotTimeRange(res.starts_at, res.ends_at, board.timeZone)],
      href: workspacePath(`/app/agenda?reservationId=${res.id}`, org),
    }));
    navigationLinks = [{ label: "Abrir Agenda", href: workspacePath("/app/agenda", org) }];
  } else if (toolName === "read_quotes") {
    if (access.segment === "estetica_automotiva") {
      const status =
        typeof params.status === "string" && ["draft", "sent", "approved", "declined", "expired"].includes(params.status)
          ? (params.status as "draft" | "sent" | "approved" | "declined" | "expired")
          : undefined;
      const { rows } = await readStudioQuotes(org, { page: 1, status });
      const statusLabels: Record<string, string> = {
        draft: "Rascunho",
        sent: "Enviado",
        approved: "Aprovado",
        declined: "Recusado",
        expired: "Expirado",
      };
      answer =
        rows.length > 0
          ? `Encontrei **${rows.length}** orçamento(s) em **${access.organizationName}**.`
          : `Nenhum orçamento encontrado com esse filtro em **${access.organizationName}**.`;
      cards = rows.slice(0, 10).map(quote => ({
        id: quote.id,
        title: quote.title,
        subtitle: `${quote.client_name} · ${quote.quote_details.vehicle.brand} ${quote.quote_details.vehicle.model} (${quote.quote_details.vehicle.plate})`,
        badge: statusLabels[quote.status] ?? quote.status,
        meta: [formatCentsPtBr(quote.total_cents), `Validade ${formatYmdPtBr(quote.expires_on)}`],
        href: workspacePath("/app/sales/proposals?mode=quotes", org),
      }));
      navigationLinks = [{ label: "Abrir Orçamentos", href: workspacePath("/app/sales/proposals?mode=quotes", org) }];
    } else {
      const listing = await commercialListing(org, { view: "proposals", page: 1, ...(query ? { q: query } : {}) });
      const rows = (listing.rows ?? []) as Array<{ id: string; title: string; kind: string; current_version: number; approved_version: number | null }>;
      answer =
        rows.length > 0
          ? `Encontrei **${rows.length}** proposta(s) comercial(is) em **${access.organizationName}**.`
          : `Nenhuma proposta cadastrada ainda em **${access.organizationName}**.`;
      cards = rows.slice(0, 10).map(doc => ({
        id: doc.id,
        title: doc.title,
        subtitle: doc.kind === "quote" ? "Orçamento" : "Proposta",
        badge: doc.approved_version ? `Aprovada v${doc.approved_version}` : `Versão v${doc.current_version}`,
        href: workspacePath("/app/sales/proposals", org),
      }));
      navigationLinks = [{ label: "Abrir Propostas", href: workspacePath("/app/sales/proposals", org) }];
    }
  } else if (toolName === "read_clients") {
    const contactsRes = await access.client
      .from("commercial_contacts")
      .select("id,name,phone,email,customer_at")
      .eq("organization_id", org)
      .is("archived_at", null)
      .order("name", { ascending: true })
      .limit(40)
      .overrideTypes<Array<{ id: string; name: string; phone: string; email: string; customer_at: string | null }>, { merge: false }>();
    const allContacts = contactsRes.error ? [] : (contactsRes.data ?? []);
    const assetsRes =
      access.segment === "estetica_automotiva"
        ? await access.client
            .from("customer_assets")
            .select("id,contact_id,brand,model,identifier")
            .eq("organization_id", org)
            .limit(80)
            .overrideTypes<Array<{ id: string; contact_id: string; brand: string; model: string; identifier: string }>, { merge: false }>()
        : { data: [] as Array<{ id: string; contact_id: string; brand: string; model: string; identifier: string }>, error: null };
    const assets = assetsRes.error ? [] : (assetsRes.data ?? []);
    const assetsByContact = new Map<string, string[]>();
    for (const asset of assets) {
      const list = assetsByContact.get(asset.contact_id) ?? [];
      list.push(`${asset.brand} ${asset.model} (${asset.identifier})`);
      assetsByContact.set(asset.contact_id, list);
    }
    const needle = normalizeText(query);
    const filtered = needle
      ? allContacts.filter(contact => {
          const vehicles = (assetsByContact.get(contact.id) ?? []).join(" ");
          return (
            normalizeText(contact.name).includes(needle) ||
            normalizeText(contact.phone).includes(needle) ||
            normalizeText(vehicles).includes(needle)
          );
        })
      : allContacts;
    answer =
      filtered.length > 0
        ? `Encontrei **${filtered.length}** cliente(s) em **${access.organizationName}**${query ? ` para "${query}"` : ""}.`
        : `Nenhum cliente encontrado em **${access.organizationName}**${query ? ` para "${query}"` : ""}.`;
    cards = filtered.slice(0, 10).map(contact => ({
      id: contact.id,
      title: contact.name,
      subtitle: contact.phone || contact.email || "Sem telefone cadastrado",
      badge: contact.customer_at ? "Cliente" : "Contato",
      meta: assetsByContact.get(contact.id) ?? [],
      href: workspacePath(`/app/sales/contacts?id=${contact.id}`, org),
    }));
    navigationLinks = [{ label: "Abrir Clientes", href: workspacePath("/app/sales/contacts", org) }];
  } else if (toolName === "read_catalog") {
    if (access.segment !== "estetica_automotiva") {
      return executeReadTool(access, "read_workspace_profile", params);
    }
    const [services, boxes] =
      access.role === "owner"
        ? await readCatalogSettings(org, 1, 1).then(data => [data.services, data.boxes] as const)
        : await Promise.all([readActiveCatalog(org, "services"), readActiveCatalog(org, "boxes")]);
    answer = `Catálogo de **${access.organizationName}**: **${services.length}** serviço(s) e **${boxes.length}** box(es).`;
    cards = [
      ...services.slice(0, 8).map(svc => ({
        id: svc.id,
        title: svc.name,
        subtitle: `${formatCentsPtBr(svc.base_price_cents)} · ${serviceDuration(svc)}`,
        badge: svc.active ? "Serviço ativo" : "Serviço inativo",
        href: access.role === "owner" ? workspacePath("/app/settings/workspace", org) : workspacePath("/app/sales/proposals?mode=quotes", org),
      })),
      ...boxes.slice(0, 6).map(box => ({
        id: box.id,
        title: box.name,
        subtitle: box.description || "Box operacional",
        badge: box.active ? "Box ativo" : "Box inativo",
        href: workspacePath("/app/agenda", org),
      })),
    ];
    navigationLinks =
      access.role === "owner"
        ? [{ label: "Gerenciar catálogo", href: workspacePath("/app/settings/workspace", org) }]
        : [{ label: "Abrir Agenda", href: workspacePath("/app/agenda", org) }];
  } else if (toolName === "read_returns") {
    if (access.segment === "estetica_automotiva") {
      const snapshot = await readStudioMaintenanceReturns(org, { status: "open" });
      answer =
        snapshot.returns.length > 0
          ? `Há **${snapshot.returns.length}** retorno(s) de manutenção em aberto (${snapshot.counts.pending} pendente(s), ${snapshot.counts.contacted} contatado(s)) em **${access.organizationName}**.`
          : `Nenhum retorno de manutenção em aberto em **${access.organizationName}**.`;
      cards = snapshot.returns.slice(0, 10).map(item => ({
        id: item.id,
        title: `${item.contact_name} · ${item.vehicle_brand} ${item.vehicle_model}`,
        subtitle: `${item.service_name} (${item.vehicle_plate})`,
        badge: maintenanceReturnStatusLabels[item.status],
        meta: [`Previsto para ${formatYmdPtBr(item.due_on)}`],
        href: workspacePath("/app", org),
      }));
      navigationLinks = [{ label: "Abrir Hoje e Retornos", href: workspacePath("/app", org) }];
    } else {
      const listing = await commercialListing(org, { view: "follow-ups", page: 1 }).catch(() => ({ rows: [] }));
      const rows = (listing.rows ?? []) as Array<{ id: string; name: string; company?: string; next_contact?: string | null; next_action?: string }>;
      answer =
        rows.length > 0
          ? `Encontrei **${rows.length}** retorno(s) na fila comercial de **${access.organizationName}**.`
          : `Nenhum retorno pendente em **${access.organizationName}**.`;
      cards = rows.slice(0, 10).map(lead => ({
        id: lead.id,
        title: lead.name,
        subtitle: lead.next_action || lead.company || "Retorno comercial",
        badge: lead.next_contact ? formatYmdPtBr(lead.next_contact) : "Sem data",
        href: workspacePath("/app/sales/leads", org),
      }));
      navigationLinks = [{ label: "Abrir Retornos", href: workspacePath("/app/sales/leads", org) }];
    }
  } else if (toolName === "read_deals") {
    const listing = await commercialListing(org, { view: "opportunities", page: 1, ...(query ? { q: query } : {}) }).catch(
      () => ({ rows: [] }),
    );
    const rows = (listing.rows ?? []) as Array<{
      id: string;
      title: string;
      contact: string;
      stage: string;
      outcome: string;
      amount_cents: number | null;
      next_contact: string | null;
    }>;
    answer =
      rows.length > 0
        ? `Encontrei **${rows.length}** negociação(ões) no funil de **${access.organizationName}**.`
        : `Nenhuma negociação encontrada no funil de **${access.organizationName}**.`;
    cards = rows.slice(0, 10).map(deal => ({
      id: deal.id,
      title: deal.title,
      subtitle: deal.contact,
      badge: deal.stage,
      meta: [
        ...(deal.amount_cents != null ? [formatCentsPtBr(deal.amount_cents)] : []),
        ...(deal.next_contact ? [`Retorno ${formatYmdPtBr(deal.next_contact)}`] : []),
      ],
      href: workspacePath("/app/sales/opportunities", org),
    }));
    navigationLinks = [{ label: "Abrir Funil", href: workspacePath("/app/sales/opportunities", org) }];
  } else if (toolName === "diagnose_weekly_open_slots") {
    const parsed = parse(aiDiagnoseWeeklyOpenSlotsParamsSchema, params);
    if (access.segment !== "estetica_automotiva") {
      const [dealsRes, followUpsRes] = await Promise.all([
        commercialListing(org, { view: "opportunities", page: 1 }).catch(() => ({ rows: [] })),
        commercialListing(org, { view: "follow-ups", page: 1 }).catch(() => ({ rows: [] })),
      ]);
      const openDeals = (dealsRes.rows ?? []).length;
      const openFollowUps = (followUpsRes.rows ?? []).length;
      answer = `A análise de janelas livres por box se aplica a workspaces de **Estética Automotiva**. Em **${access.organizationName}** (Workspace geral), você tem **${openDeals}** negociação(ões) aberta(s) e **${openFollowUps}** retorno(s) comercial(is) na fila.`;
      navigationLinks = [
        { label: "Abrir Funil", href: workspacePath("/app/sales/opportunities", org) },
        { label: "Abrir Retornos", href: workspacePath("/app/sales/leads", org) },
      ];
    } else {
      const todayYmd = workspaceDate(access.timeZone);
      const todayWeekday = new Date(`${todayYmd}T12:00:00Z`).getUTCDay();
      const anchorDate =
        parsed.date ??
        (todayWeekday === 0 && !parsed.include_sunday ? addCalendarDays(todayYmd, 1) : todayYmd);
      const board = await readAgendaBoard(org, {
        view: "week",
        date: anchorDate,
        includeSunday: parsed.include_sunday,
      });

      if (board.resources.length === 0) {
        answer = `Não há boxes ativos cadastrados em **${access.organizationName}**. Cadastre ou ative ao menos um box em Configurações para analisar as janelas livres da semana.`;
        navigationLinks =
          access.role === "owner"
            ? [{ label: "Abrir Configurações", href: workspacePath("/app/settings/workspace", org) }]
            : [{ label: "Abrir Agenda", href: workspacePath("/app/agenda", org) }];
      } else {
        const weekBounds = agendaWeekBounds(board.date, parsed.include_sunday);
        const diagnosis = computeWeeklyOpenSlots({
          resources: board.resources,
          reservations: board.reservations,
          weekDays: weekBounds.days,
          todayYmd,
          nowIso: new Date().toISOString(),
          timeZone: board.timeZone,
          minSlotMinutes: parsed.min_slot_minutes,
        });
        const canCreate = canUseAiTool(access.role, "create_reservation");
        cards = diagnosis.bestSlots.slice(0, 8).map((slot, index) => ({
          id: `${slot.resourceId}:${slot.startsAt}`,
          title: `${slot.dayLabel} · ${slot.startTime}–${slot.endTime}`,
          subtitle: slot.resourceName,
          badge:
            index === 0 && slot.durationMinutes >= 240
              ? `Melhor janela · ${slot.durationLabel}`
              : slot.durationLabel,
          meta: [formatYmdPtBr(slot.date)],
          href: canCreate
            ? agendaUrl(org, { date: slot.date, box: slot.resourceId, novo: true })
            : agendaUrl(org, { date: slot.date, box: slot.resourceId }),
        }));
        const topSlot = diagnosis.bestSlots[0];
        answer =
          diagnosis.totalOpenSlots > 0 && topSlot
            ? `Encontrei **${diagnosis.totalOpenSlots}** janela(s) livre(s) (${Math.round((diagnosis.totalOpenMinutes / 60) * 10) / 10}h disponíveis no total) em **${diagnosis.activeBoxCount}** box(es) ativo(s) de ${formatYmdPtBr(weekBounds.start)} a ${formatYmdPtBr(weekBounds.end)}. Destaque: **${topSlot.dayLabel} (${topSlot.startTime}–${topSlot.endTime})** em **${topSlot.resourceName}** (${topSlot.durationLabel}).`
            : `Não há janelas livres com pelo menos ${parsed.min_slot_minutes} minutos no restante da semana (${formatYmdPtBr(weekBounds.start)} a ${formatYmdPtBr(weekBounds.end)}) nos ${diagnosis.activeBoxCount} box(es) ativo(s) de **${access.organizationName}**.`;
        navigationLinks = [
          { label: "Abrir Agenda", href: agendaUrl(org, { view: "week", date: anchorDate }) },
        ];
      }
    }
  } else if (toolName === "diagnose_stale_quotes") {
    const parsed = parse(aiDiagnoseStaleQuotesParamsSchema, params);
    const canWhatsApp = canUseAiTool(access.role, "prepare_whatsapp_draft");
    if (access.segment === "estetica_automotiva") {
      const quotesRes = await access.client
        .from("studio_quote_listing")
        .select(
          "id,title,contact_id,quote_asset_id,current_version,created_at,quote_sent_at,quote_decided_at,quote_expires_at,status,client_name,expires_on,total_cents,quote_details",
        )
        .eq("organization_id", org)
        .eq("status", "sent")
        .order("quote_sent_at", { ascending: true })
        .limit(100)
        .overrideTypes<StudioQuoteRow[], { merge: false }>();
      if (quotesRes.error) throw new ApiError("unavailable");
      const staleQuotes = filterStaleSentQuotes(quotesRes.data ?? [], {
        minDays: parsed.min_days,
        nowMs: Date.now(),
        timeZone: access.timeZone,
      });

      const contactIds = [...new Set(staleQuotes.map(item => item.quote.contact_id).filter(Boolean))];
      const phoneByContact = new Map<string, string>();
      if (contactIds.length > 0) {
        const contactsRes = await access.client
          .from("commercial_contacts")
          .select("id,phone")
          .eq("organization_id", org)
          .in("id", contactIds)
          .overrideTypes<Array<{ id: string; phone: string | null }>, { merge: false }>();
        if (!contactsRes.error) {
          for (const contact of contactsRes.data ?? []) {
            phoneByContact.set(contact.id, (contact.phone ?? "").trim());
          }
        }
      }

      cards = staleQuotes.slice(0, 10).map(({ quote, daysWaiting, sentYmd }) => {
        const hasPhone = Boolean(phoneByContact.get(quote.contact_id));
        return {
          id: quote.id,
          title: quote.title,
          subtitle: `${quote.client_name} · ${quote.quote_details.vehicle.brand} ${quote.quote_details.vehicle.model} (${quote.quote_details.vehicle.plate})`,
          badge: `Sem resposta há ${daysWaiting} dias`,
          meta: [
            formatCentsPtBr(quote.total_cents),
            `Enviado em ${formatYmdPtBr(sentYmd)}`,
            `Validade ${formatYmdPtBr(quote.expires_on)}`,
            hasPhone ? "WhatsApp cadastrado" : "Sem telefone cadastrado",
          ],
          href: studioQuoteUrl(org, { id: quote.id }),
          ...(canWhatsApp
            ? {
                action: {
                  label: "Preparar WhatsApp",
                  tool: "prepare_whatsapp_draft" as const,
                  params: { kind: "quote_follow_up" as const, quote_id: quote.id },
                },
              }
            : {}),
        };
      });
      answer =
        staleQuotes.length > 0
          ? `Encontrei **${staleQuotes.length}** orçamento(s) enviado(s) sem decisão há mais de **${parsed.min_days} dia(s)** em **${access.organizationName}**. Você pode abrir cada pedido ou preparar um rascunho editável de WhatsApp para revisão.`
          : `Nenhum orçamento enviado está sem resposta há mais de ${parsed.min_days} dia(s) em **${access.organizationName}**.`;
      navigationLinks = [
        { label: "Abrir Orçamentos", href: studioQuoteUrl(org, { status: "sent" }) },
      ];
    } else {
      const docsRes = await access.client
        .from("commercial_documents")
        .select("id,kind,title,current_version,approved_version,opportunity_id,contact_id,created_at")
        .eq("organization_id", org)
        .in("kind", ["proposal", "quote"])
        .is("approved_version", null)
        .order("created_at", { ascending: true })
        .limit(100)
        .overrideTypes<
          Array<{
            id: string;
            kind: string;
            title: string;
            current_version: number;
            approved_version: number | null;
            opportunity_id: string | null;
            contact_id: string | null;
            created_at: string;
          }>,
          { merge: false }
        >();
      if (docsRes.error) throw new ApiError("unavailable");
      const nowMs = Date.now();
      const thresholdMs = parsed.min_days * 86_400_000;
      const staleDocs = (docsRes.data ?? [])
        .filter(doc => {
          const createdMs = Date.parse(doc.created_at);
          return Number.isFinite(createdMs) && nowMs - createdMs > thresholdMs;
        })
        .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));

      const contactIds = [
        ...new Set(staleDocs.map(doc => doc.contact_id).filter((id): id is string => Boolean(id))),
      ];
      const contactById = new Map<string, { name: string; phone: string }>();
      if (contactIds.length > 0) {
        const contactsRes = await access.client
          .from("commercial_contacts")
          .select("id,name,phone")
          .eq("organization_id", org)
          .in("id", contactIds)
          .overrideTypes<Array<{ id: string; name: string; phone: string | null }>, { merge: false }>();
        if (!contactsRes.error) {
          for (const contact of contactsRes.data ?? []) {
            contactById.set(contact.id, {
              name: contact.name,
              phone: (contact.phone ?? "").trim(),
            });
          }
        }
      }

      cards = staleDocs.slice(0, 10).map(doc => {
        const daysWaiting = Math.floor((nowMs - Date.parse(doc.created_at)) / 86_400_000);
        const createdYmd = workspaceDate(access.timeZone, new Date(doc.created_at));
        const contact = doc.contact_id ? contactById.get(doc.contact_id) : undefined;
        const hasPhone = Boolean(contact?.phone);
        return {
          id: doc.id,
          title: doc.title,
          subtitle: `${contact?.name ?? "Sem contato vinculado"} · ${doc.kind === "quote" ? "Orçamento" : "Proposta"} v${doc.current_version}`,
          badge: `Sem resposta há ${daysWaiting} dias`,
          meta: [
            `Criado em ${formatYmdPtBr(createdYmd)}`,
            hasPhone ? "WhatsApp cadastrado" : "Sem telefone cadastrado",
          ],
          href: workspacePath("/app/sales/proposals", org),
          ...(canWhatsApp && doc.contact_id
            ? {
                action: {
                  label: "Preparar WhatsApp",
                  tool: "prepare_whatsapp_draft" as const,
                  params: {
                    kind: "quote_follow_up" as const,
                    quote_id: doc.id,
                    contact_id: doc.contact_id,
                  },
                },
              }
            : {}),
        };
      });
      answer =
        staleDocs.length > 0
          ? `Encontrei **${staleDocs.length}** proposta(s) comercial(is) sem aprovação há mais de **${parsed.min_days} dia(s)** em **${access.organizationName}**.`
          : `Nenhuma proposta comercial está pendente há mais de ${parsed.min_days} dia(s) em **${access.organizationName}**.`;
      navigationLinks = [
        { label: "Abrir Propostas", href: workspacePath("/app/sales/proposals", org) },
      ];
    }
  } else {
    const profileState = await readBusinessProfile(access.client, org);
    const profile = profileState.profile;
    answer = profile
      ? `Perfil de **${profile.business_name || access.organizationName}**: horários "${profile.hours || "não informado"}", pagamento "${profile.payment || "não informado"}", localização "${profile.location || "não informada"}".`
      : `O perfil comercial de **${access.organizationName}** ainda não foi preenchido em Configurações.`;
    if (profile) {
      cards = [
        {
          id: "profile",
          title: profile.business_name || access.organizationName,
          subtitle: profile.services || "Serviços não descritos",
          badge: access.segment === "estetica_automotiva" ? "Estúdio" : "Workspace",
          meta: [
            ...(profile.hours ? [`Horário: ${profile.hours}`] : []),
            ...(profile.location ? [`Local: ${profile.location}`] : []),
            ...(profile.whatsapp_number ? [`WhatsApp: ${profile.whatsapp_number}`] : []),
          ],
          href: workspacePath("/app/settings/workspace", org),
        },
      ];
    }
    navigationLinks =
      access.role === "owner" || (access.segment === "geral" && access.role === "admin")
        ? [{ label: "Abrir Configurações", href: workspacePath("/app/settings/workspace", org) }]
        : [];
  }

  const auditId = await logNonBlockingAudit(access, {
    action_kind: "read",
    tool_name: toolName,
    status: "executed",
    summary: `Consulta ${toolLabel(toolName)} (${cards.length} item(ns))`,
    result_summary: answer.slice(0, 300),
  });

  return {
    kind: "read_result",
    answer,
    toolName,
    toolLabel: toolLabel(toolName),
    auditId,
    cards,
    proposal: null,
    whatsappDraft: null,
    navigationLinks,
    engine: "operations",
  };
}

// --- WhatsApp Draft Builder (editable, zero automatic sending) ---

async function buildWhatsAppDraft(
  access: ResolvedAccess,
  rawParams: Record<string, unknown>,
): Promise<AiAssistantTurnResponse> {
  if (!canUseAiTool(access.role, "prepare_whatsapp_draft")) {
    throw new ApiError("forbidden");
  }
  const params = parse(aiWhatsAppDraftParamsSchema, rawParams);
  const org = access.organizationId;

  let recipientName = "Cliente";
  let phone = "";
  let message = "";
  let contextLabel = "Contato do workspace";
  let kind: WhatsappDraftKind = params.kind;

  if (access.segment === "estetica_automotiva" && (params.return_id || kind === "maintenance_return")) {
    const returns = await readStudioMaintenanceReturns(org, { status: "open" });
    const target = params.return_id
      ? returns.returns.find(item => item.id === params.return_id)
      : params.query
        ? returns.returns.find(item =>
            normalizeText(`${item.contact_name} ${item.vehicle_model} ${item.vehicle_plate}`).includes(
              normalizeText(params.query ?? ""),
            ),
          ) ?? returns.returns[0]
        : returns.returns[0];

    if (target) {
      recipientName = target.contact_name;
      phone = target.contact_phone;
      message = defaultReturnWhatsAppMessage({
        clientName: target.contact_name,
        vehicleLabel: `${target.vehicle_brand} ${target.vehicle_model}`.trim(),
        plate: target.vehicle_plate,
        serviceName: target.service_name,
        dueOn: target.due_on,
      });
      contextLabel = `Retorno · ${target.vehicle_brand} ${target.vehicle_model} (${target.vehicle_plate})`;
      kind = "maintenance_return";
    }
  }

  if (!message && access.segment === "estetica_automotiva" && (params.reservation_id || kind === "reservation_confirmation" || kind === "vehicle_ready")) {
    const reservation = params.reservation_id
      ? await readAgendaReservation(org, params.reservation_id).catch(() => null)
      : await readAgendaBoard(org, { view: "week" })
          .then(board => {
            const candidates = board.reservations.filter(item => item.kind === "reservation");
            if (params.query) {
              const needle = normalizeText(params.query);
              return (
                candidates.find(item =>
                  normalizeText(`${item.contact_name ?? ""} ${item.vehicle_model ?? ""} ${item.vehicle_plate ?? ""}`).includes(needle),
                ) ?? candidates[0]
              );
            }
            return candidates[0];
          })
          .catch(() => null);

    if (reservation && reservation.contact_name) {
      recipientName = reservation.contact_name;
      phone = reservation.contact_phone ?? "";
      const vehicle = `${reservation.vehicle_brand ?? ""} ${reservation.vehicle_model ?? ""}`.trim() || "veículo";
      const plate = reservation.vehicle_plate ? ` (${reservation.vehicle_plate})` : "";
      const slot = formatSlotTimeRange(reservation.starts_at, reservation.ends_at, access.timeZone);
      if (kind === "vehicle_ready") {
        message = `Olá, ${recipientName}! O seu ${vehicle}${plate} já está pronto para retirada aqui na ${access.organizationName}. Qual horário fica melhor para você buscar?`;
        contextLabel = `Veículo pronto · ${vehicle}${plate}`;
      } else {
        message = `Olá, ${recipientName}! Passando para confirmar o agendamento do seu ${vehicle}${plate} na ${access.organizationName} (${reservation.resource_name}, ${slot}) para ${reservation.service_name ?? reservation.service_description}. Está tudo certo para nos encontrarmos?`;
        contextLabel = `Agendamento · ${reservation.resource_name}`;
      }
    }
  }

  if (!message && access.segment === "estetica_automotiva" && (params.quote_id || kind === "quote_follow_up")) {
    const quotes = params.quote_id
      ? await readStudioQuotes(org, { page: 1, id: params.quote_id })
      : await readStudioQuotes(org, { page: 1 }).catch(() => ({ rows: [] }));
    if (params.quote_id && !quotes.rows[0]) {
      throw new ApiError("not_found");
    }
    const needle = normalizeText(params.query ?? "");
    const quote = needle
      ? quotes.rows.find(row => normalizeText(`${row.client_name} ${row.title} ${row.quote_details.vehicle.plate}`).includes(needle)) ??
        quotes.rows[0]
      : quotes.rows[0];
    if (quote) {
      const contactRes = await access.client
        .from("commercial_contacts")
        .select("name,phone")
        .eq("organization_id", org)
        .eq("id", quote.contact_id)
        .maybeSingle()
        .overrideTypes<{ name: string; phone: string } | null, { merge: false }>();
      recipientName = contactRes.data?.name ?? quote.client_name;
      phone = contactRes.data?.phone ?? "";
      const vehicle = `${quote.quote_details.vehicle.brand} ${quote.quote_details.vehicle.model}`.trim();
      message = `Olá, ${recipientName}! Tudo bem? Passando para saber se conseguiu analisar o orçamento "${quote.title}" para o seu ${vehicle} no valor de ${formatCentsPtBr(quote.total_cents)} (válido até ${formatYmdPtBr(quote.expires_on)}). Se quiser, já podemos reservar o melhor horário na ${access.organizationName}!`;
      contextLabel = `Orçamento · ${quote.title}`;
      kind = "quote_follow_up";
    }
  }

  if (!message && access.segment !== "estetica_automotiva" && params.quote_id) {
    const docRes = await access.client
      .from("commercial_documents")
      .select("id,kind,title,current_version,approved_version,contact_id,created_at")
      .eq("organization_id", org)
      .eq("id", params.quote_id)
      .maybeSingle()
      .overrideTypes<
        {
          id: string;
          kind: string;
          title: string;
          current_version: number;
          approved_version: number | null;
          contact_id: string | null;
          created_at: string;
        } | null,
        { merge: false }
      >();
    if (docRes.error) throw new ApiError("unavailable");
    const doc = docRes.data;
    if (!doc) throw new ApiError("not_found");

    const targetContactId = params.contact_id ?? doc.contact_id;
    if (targetContactId) {
      const contactRes = await access.client
        .from("commercial_contacts")
        .select("name,phone")
        .eq("organization_id", org)
        .eq("id", targetContactId)
        .is("archived_at", null)
        .maybeSingle()
        .overrideTypes<{ name: string; phone: string | null } | null, { merge: false }>();
      if (contactRes.data) {
        recipientName = contactRes.data.name;
        phone = contactRes.data.phone ?? "";
      }
    }
    const docNoun = doc.kind === "quote" ? "o orçamento" : "a proposta";
    message = `Olá, ${recipientName}! Tudo bem? Passando para saber se conseguiu analisar ${docNoun} "${doc.title}" enviada pela ${access.organizationName}. Se quiser revisar condições ou tirar dúvidas, estou à disposição!`;
    contextLabel = `${doc.kind === "quote" ? "Orçamento" : "Proposta"} · ${doc.title}`;
    kind = "quote_follow_up";
  }

  if (!message) {
    const contactsRes = await access.client
      .from("commercial_contacts")
      .select("id,name,phone")
      .eq("organization_id", org)
      .is("archived_at", null)
      .order("name", { ascending: true })
      .limit(40)
      .overrideTypes<Array<{ id: string; name: string; phone: string }>, { merge: false }>();
    const contacts = contactsRes.error ? [] : (contactsRes.data ?? []);
    const target = params.contact_id
      ? contacts.find(item => item.id === params.contact_id)
      : params.query
        ? contacts.find(item => normalizeText(item.name).includes(normalizeText(params.query ?? ""))) ?? contacts[0]
        : contacts[0];
    if (target) {
      recipientName = target.name;
      phone = target.phone;
      contextLabel = `Contato · ${target.name}`;
    }
    message = `Olá, ${recipientName}! Tudo bem? Aqui é da equipe ${access.organizationName}. Como podemos ajudar no seu atendimento hoje?`;
  }

  if (params.custom_note) {
    message = `${message}\n\n${params.custom_note}`;
  }

  const whatsappUrl = buildAiWhatsAppUrl(phone, message);
  const auditRow = await insertAuditRow(access, {
    action_kind: "whatsapp",
    tool_name: "prepare_whatsapp_draft",
    status: "executed",
    summary: `Rascunho de WhatsApp preparado para ${recipientName} (${contextLabel}).`,
    payload: { kind, recipientName, hasPhone: Boolean(phone) },
    result_summary: message.slice(0, 300),
    owner_only: false,
  });

  const draft: AiWhatsAppDraft = {
    auditId: auditRow.id,
    kind,
    recipientName,
    phone,
    message,
    whatsappUrl,
    contextLabel,
    notice: "Rascunho editável — nenhuma mensagem é enviada automaticamente. Revise o texto e clique para abrir no WhatsApp.",
  };

  return {
    kind: "whatsapp_draft",
    answer: `Preparei um rascunho de WhatsApp para **${recipientName}** (${contextLabel}). Revise o texto abaixo antes de abrir o WhatsApp.`,
    toolName: "prepare_whatsapp_draft",
    toolLabel: toolLabel("prepare_whatsapp_draft"),
    auditId: auditRow.id,
    cards: [],
    proposal: null,
    whatsappDraft: draft,
    navigationLinks: [],
    engine: "operations",
  };
}

// --- Two-Step Write Proposals (Step 1: validate + snapshot + pending_confirmation; zero writes!) ---

async function createWriteProposal(
  access: ResolvedAccess,
  toolName: AiWriteToolName,
  rawParams: Record<string, unknown>,
): Promise<AiAssistantTurnResponse> {
  // Strict RBAC check at proposal creation time!
  if (!canUseAiTool(access.role, toolName)) {
    throw new ApiError("forbidden");
  }

  const org = access.organizationId;
  const ownerOnly = isOwnerOnlyAiTool(toolName);
  const studioOnlyTools = new Set<AiWriteToolName>([
    "update_service_price",
    "update_box",
    "link_vehicle",
    "create_studio_quote",
    "create_reservation",
    "transition_reservation",
    "start_attendance",
    "advance_attendance",
    "update_maintenance_return",
  ]);
  if (studioOnlyTools.has(toolName) && access.segment !== "estetica_automotiva") {
    throw new ApiError("forbidden");
  }

  let summary = "";
  let normalizedPayload: Record<string, unknown> = {};
  let beforeSnap: AiProposalSnapshot;
  let afterSnap: AiProposalSnapshot;

  switch (toolName) {
    case "update_service_price": {
      const input = parse(aiUpdateServicePriceParamsSchema, rawParams);
      const catalog = await readCatalogSettings(org, 1, 1);
      const existing: StudioService | undefined = input.service_id
        ? catalog.services.find(item => item.id === input.service_id)
        : input.service_name
          ? catalog.services.find(item => normalizeText(item.name) === normalizeText(input.service_name ?? "")) ??
            catalog.services.find(item => normalizeText(item.name).includes(normalizeText(input.service_name ?? "")))
          : undefined;

      if (!existing && (input.base_price_cents === undefined || !input.service_name)) {
        throw new ApiError("not_found");
      }

      const nextName = input.new_name ?? existing?.name ?? input.service_name!;
      const nextPrice = input.base_price_cents ?? existing?.base_price_cents ?? 0;
      const nextDurationVal = input.duration_value ?? (existing ? Number(existing.duration_value) : 2);
      const nextDurationUnit = input.duration_unit ?? existing?.duration_unit ?? "hours";
      const nextActive = input.active ?? existing?.active ?? true;

      const changes: AiChangeDiffItem[] = [];
      if (!existing || nextName !== existing.name) {
        changes.push({ field: "name", label: "Serviço", before: existing?.name ?? "Novo serviço", after: nextName });
      }
      if (!existing || nextPrice !== existing.base_price_cents) {
        changes.push({
          field: "base_price_cents",
          label: "Preço base",
          before: existing ? formatCentsPtBr(existing.base_price_cents) : "—",
          after: formatCentsPtBr(nextPrice),
        });
      }
      if (!existing || nextDurationVal !== Number(existing.duration_value) || nextDurationUnit !== existing.duration_unit) {
        changes.push({
          field: "duration",
          label: "Duração",
          before: existing ? serviceDuration(existing) : "—",
          after: serviceDuration({ duration_value: nextDurationVal, duration_unit: nextDurationUnit }),
        });
      }
      if (existing && nextActive !== existing.active) {
        changes.push({
          field: "active",
          label: "Status",
          before: existing.active ? "Ativo" : "Inativo",
          after: nextActive ? "Ativo" : "Inativo",
        });
      }

      if (!changes.length) {
        throw new ApiError("invalid");
      }

      summary = existing
        ? `Atualizar serviço "${existing.name}": ${changes.map(c => `${c.label} ${c.before} → ${c.after}`).join(" · ")}`
        : `Cadastrar novo serviço "${nextName}" por ${formatCentsPtBr(nextPrice)}`;

      normalizedPayload = {
        mode: existing ? "update" : "create",
        target: existing ? { id: existing.id, revision: existing.revision } : null,
        value: {
          name: nextName,
          duration_value: nextDurationVal,
          duration_unit: nextDurationUnit,
          base_price_cents: nextPrice,
        },
        active_changed: Boolean(existing && nextActive !== existing.active),
        active: nextActive,
      };

      beforeSnap = {
        summary: existing
          ? `${existing.name}: ${formatCentsPtBr(existing.base_price_cents)} (${serviceDuration(existing)})`
          : "Serviço ainda não cadastrado",
        entityLabel: existing ? existing.name : nextName,
        changes,
        raw: existing ? { ...existing } : undefined,
      };
      afterSnap = {
        summary: `${nextName}: ${formatCentsPtBr(nextPrice)} (${serviceDuration({ duration_value: nextDurationVal, duration_unit: nextDurationUnit })})`,
        entityLabel: nextName,
        changes,
        raw: normalizedPayload.value as Record<string, unknown>,
      };
      break;
    }

    case "update_box": {
      const input = parse(aiUpdateBoxParamsSchema, rawParams);
      const catalog = await readCatalogSettings(org, 1, 1);
      const existing: StudioBox | undefined = input.box_id
        ? catalog.boxes.find(item => item.id === input.box_id)
        : input.box_name
          ? catalog.boxes.find(item => normalizeText(item.name) === normalizeText(input.box_name ?? "")) ??
            catalog.boxes.find(item => normalizeText(item.name).includes(normalizeText(input.box_name ?? "")))
          : undefined;

      const nextName = input.new_name ?? existing?.name ?? input.box_name!;
      const nextDescription = input.description ?? existing?.description ?? "";
      const nextOrder = input.display_order ?? existing?.display_order ?? catalog.boxes.length + 1;
      const nextActive = input.active ?? existing?.active ?? true;

      const changes: AiChangeDiffItem[] = [];
      if (!existing || nextName !== existing.name) {
        changes.push({ field: "name", label: "Box", before: existing?.name ?? "Novo box", after: nextName });
      }
      if (!existing || nextDescription !== existing.description) {
        changes.push({ field: "description", label: "Descrição", before: existing?.description || "—", after: nextDescription || "—" });
      }
      if (!existing || nextOrder !== existing.display_order) {
        changes.push({ field: "display_order", label: "Ordem", before: existing ? String(existing.display_order) : "—", after: String(nextOrder) });
      }
      if (existing && nextActive !== existing.active) {
        changes.push({ field: "active", label: "Status", before: existing.active ? "Ativo" : "Inativo", after: nextActive ? "Ativo" : "Inativo" });
      }
      if (!changes.length) throw new ApiError("invalid");

      summary = existing ? `Atualizar box "${existing.name}"` : `Cadastrar novo box "${nextName}"`;
      normalizedPayload = {
        mode: existing ? "update" : "create",
        target: existing ? { id: existing.id, revision: existing.revision } : null,
        value: { name: nextName, description: nextDescription, display_order: nextOrder },
        active_changed: Boolean(existing && nextActive !== existing.active),
        active: nextActive,
      };
      beforeSnap = {
        summary: existing ? `${existing.name} (ordem ${existing.display_order})` : "Box não cadastrado",
        entityLabel: existing?.name ?? nextName,
        changes,
      };
      afterSnap = {
        summary: `${nextName} (ordem ${nextOrder})`,
        entityLabel: nextName,
        changes,
      };
      break;
    }

    case "update_workspace_settings": {
      const input = parse(aiUpdateWorkspaceSettingsParamsSchema, rawParams);
      const currentState = await readBusinessProfile(access.client, org);
      const existing = currentState.profile ?? { ...emptyBusinessProfile, business_name: access.organizationName };
      const merged = {
        business_name: input.business_name ?? (existing.business_name || access.organizationName),
        hours: input.hours ?? existing.hours,
        services: input.services ?? existing.services,
        payment: input.payment ?? existing.payment,
        location: input.location ?? existing.location,
        scheduling: input.scheduling ?? existing.scheduling,
        whatsapp_number: input.whatsapp_number ?? existing.whatsapp_number,
        whatsapp_message: input.whatsapp_message ?? existing.whatsapp_message,
      };
      // Validate against canonical businessProfileInput schema BEFORE proposing!
      const validated = parse(businessProfileInput, merged);
      const labels: Record<string, string> = {
        business_name: "Nome do negócio",
        hours: "Horário de atendimento",
        services: "Serviços",
        payment: "Formas de pagamento",
        location: "Localização",
        scheduling: "Agendamento",
        whatsapp_number: "WhatsApp",
        whatsapp_message: "Mensagem inicial WhatsApp",
      };
      const changes: AiChangeDiffItem[] = [];
      for (const [field, label] of Object.entries(labels)) {
        if (input[field as keyof typeof input] !== undefined) {
          const prev = String(existing[field as keyof typeof existing] ?? "");
          const next = String(validated[field as keyof typeof validated] ?? "");
          if (prev !== next) {
            changes.push({ field, label, before: prev || "—", after: next || "—" });
          }
        }
      }
      if (!changes.length) throw new ApiError("invalid");
      summary = `Atualizar configurações de ${validated.business_name}: ${changes.map(c => c.label).join(", ")}`;
      normalizedPayload = { values: validated };
      beforeSnap = {
        summary: `Configurações atuais de ${existing.business_name || access.organizationName}`,
        entityLabel: existing.business_name || access.organizationName,
        changes,
      };
      afterSnap = {
        summary: `Novas configurações de ${validated.business_name}`,
        entityLabel: validated.business_name,
        changes,
      };
      break;
    }

    case "create_contact": {
      const input = parse(aiCreateContactParamsSchema, rawParams);
      const changes: AiChangeDiffItem[] = [
        { field: "name", label: "Nome", before: "Novo cadastro", after: input.name },
        ...(input.phone ? [{ field: "phone", label: "Telefone / WhatsApp", before: "—", after: input.phone }] : []),
        ...(input.email ? [{ field: "email", label: "E-mail", before: "—", after: input.email }] : []),
        ...(input.company ? [{ field: "company", label: "Empresa", before: "—", after: input.company }] : []),
      ];
      summary = `Cadastrar cliente "${input.name}"`;
      normalizedPayload = { contact: input };
      beforeSnap = { summary: "Cliente ainda não cadastrado", entityLabel: input.name, changes };
      afterSnap = { summary: `${input.name}${input.phone ? ` · ${input.phone}` : ""}`, entityLabel: input.name, changes };
      break;
    }

    case "link_vehicle": {
      const input = parse(aiLinkVehicleParamsSchema, rawParams);
      const plate = input.identifier.toUpperCase().replace(/[\s-]/g, "");
      const changes: AiChangeDiffItem[] = [
        { field: "vehicle", label: "Veículo", before: "Sem vínculo", after: `${input.brand} ${input.model}` },
        { field: "identifier", label: "Placa", before: "—", after: plate },
      ];
      summary = `Vincular veículo ${input.brand} ${input.model} (${plate})`;
      normalizedPayload = {
        contact: input.contact_id,
        vehicle: {
          brand: input.brand,
          model: input.model,
          identifier: plate,
          color: input.color,
          year: input.year ?? null,
          notes: input.notes,
        },
      };
      beforeSnap = { summary: "Veículo não vinculado", entityLabel: plate, changes };
      afterSnap = { summary: `${input.brand} ${input.model} (${plate})`, entityLabel: plate, changes };
      break;
    }

    case "create_studio_quote": {
      const input = parse(aiCreateStudioQuoteParamsSchema, rawParams);
      const totalCents = input.lines.reduce((sum, line) => sum + line.quantity * line.unit_cents, 0);
      const changes: AiChangeDiffItem[] = [
        { field: "title", label: "Título", before: "Novo orçamento", after: input.title },
        { field: "total_cents", label: "Valor total", before: "—", after: formatCentsPtBr(totalCents) },
        { field: "expires_on", label: "Validade", before: "—", after: formatYmdPtBr(input.expires_on) },
      ];
      summary = `Criar orçamento "${input.title}" (${formatCentsPtBr(totalCents)})`;
      normalizedPayload = {
        contact: input.contact_id,
        asset: input.asset_id,
        title: input.title,
        expires_on: input.expires_on,
        lines: input.lines,
      };
      beforeSnap = { summary: "Orçamento não criado", entityLabel: input.title, changes };
      afterSnap = { summary: `${input.title} · ${formatCentsPtBr(totalCents)}`, entityLabel: input.title, changes };
      break;
    }

    case "create_reservation": {
      const input = parse(aiCreateReservationParamsSchema, rawParams);
      const slot = formatSlotTimeRange(input.starts_at, input.ends_at, access.timeZone);
      const changes: AiChangeDiffItem[] = [
        {
          field: "kind",
          label: "Tipo",
          before: "Horário livre",
          after: input.kind === "block" ? `Bloqueio (${input.block_reason})` : `Reserva (${input.service_description})`,
        },
        { field: "window", label: "Período", before: "—", after: slot },
      ];
      summary =
        input.kind === "block"
          ? `Criar bloqueio de box (${slot})`
          : `Criar agendamento (${slot}): ${input.service_description.slice(0, 80)}`;
      normalizedPayload = { reservation: input };
      beforeSnap = { summary: "Horário sem agendamento", entityLabel: slot, changes };
      afterSnap = { summary, entityLabel: slot, changes };
      break;
    }

    case "transition_reservation": {
      const input = parse(aiTransitionReservationParamsSchema, rawParams);
      const current = await readAgendaReservation(org, input.reservation_id);
      const changes: AiChangeDiffItem[] = [
        {
          field: "action",
          label: "Ação na agenda",
          before: reservationStatusLabels[current.status],
          after: input.action,
        },
        ...(input.starts_at && input.ends_at
          ? [
              {
                field: "window",
                label: "Horário",
                before: formatSlotTimeRange(current.starts_at, current.ends_at, access.timeZone),
                after: formatSlotTimeRange(input.starts_at, input.ends_at, access.timeZone),
              },
            ]
          : []),
      ];
      summary = `Atualizar agendamento de ${current.contact_name ?? current.resource_name} (${input.action})`;
      normalizedPayload = { transition: input };
      beforeSnap = {
        summary: `${current.resource_name} · ${reservationStatusLabels[current.status]}`,
        entityLabel: current.contact_name ?? current.resource_name,
        changes,
      };
      afterSnap = { summary, entityLabel: current.contact_name ?? current.resource_name, changes };
      break;
    }

    case "start_attendance": {
      const input = parse(aiStartAttendanceParamsSchema, rawParams);
      const current = await readAgendaReservation(org, input.reservation_id);
      const changes: AiChangeDiffItem[] = [
        { field: "stage", label: "Etapa em Hoje", before: "Aguardando chegada", after: "Chegada registrada" },
      ];
      summary = `Registrar chegada de ${current.contact_name ?? "cliente"} (${current.vehicle_plate ?? current.resource_name})`;
      normalizedPayload = { reservation_id: input.reservation_id };
      beforeSnap = { summary: "Aguardando chegada no box", entityLabel: current.vehicle_plate ?? current.resource_name, changes };
      afterSnap = { summary: "Chegada registrada em Hoje", entityLabel: current.vehicle_plate ?? current.resource_name, changes };
      break;
    }

    case "advance_attendance": {
      const input = parse(aiAdvanceAttendanceParamsSchema, rawParams);
      const changes: AiChangeDiffItem[] = [
        { field: "next_stage", label: "Próxima etapa", before: "Etapa atual", after: attendanceStageLabels[input.next_stage] },
        ...(input.next_maintenance_on
          ? [{ field: "next_maintenance_on", label: "Próxima manutenção", before: "—", after: formatYmdPtBr(input.next_maintenance_on) }]
          : []),
        ...(input.skip_maintenance_reason
          ? [{ field: "skip_maintenance_reason", label: "Justificativa", before: "—", after: input.skip_maintenance_reason }]
          : []),
      ];
      summary = `Avançar atendimento para "${attendanceStageLabels[input.next_stage]}"`;
      normalizedPayload = { advance: input };
      beforeSnap = { summary: "Etapa operacional atual", entityLabel: "Atendimento em Hoje", changes };
      afterSnap = { summary, entityLabel: "Atendimento em Hoje", changes };
      break;
    }

    case "update_maintenance_return": {
      const input = parse(aiUpdateReturnParamsSchema, rawParams);
      const changes: AiChangeDiffItem[] = [
        {
          field: "action",
          label: "Status do retorno",
          before: "Em aberto",
          after: input.action === "complete" ? "Concluído" : "Contatado",
        },
        ...(input.notes ? [{ field: "notes", label: "Observações", before: "—", after: input.notes }] : []),
      ];
      summary =
        input.action === "complete"
          ? "Concluir retorno de manutenção"
          : "Marcar retorno de manutenção como contatado";
      normalizedPayload = { updateReturn: input };
      beforeSnap = { summary: "Retorno em aberto", entityLabel: "Retorno de manutenção", changes };
      afterSnap = { summary, entityLabel: "Retorno de manutenção", changes };
      break;
    }

    case "create_deal": {
      const input = parse(aiCreateDealParamsSchema, rawParams);
      const listing = await commercialListing(org, { view: "opportunities", page: 1 });
      const pipelines = (listing.pipelines ?? []) as Array<{ id: string; name: string; configuration?: { stages?: string[] } }>;
      const funnel = input.funnel
        ? pipelines.find(item => item.id === input.funnel)
        : pipelines[0];
      if (!funnel) throw new ApiError("not_found");
      const stage = input.stage ?? funnel.configuration?.stages?.[0] ?? "Novo";
      const changes: AiChangeDiffItem[] = [
        { field: "title", label: "Negociação", before: "Nova negociação", after: input.title },
        { field: "stage", label: "Etapa", before: "—", after: stage },
        ...(input.amount_cents != null
          ? [{ field: "amount_cents", label: "Valor", before: "—", after: formatCentsPtBr(input.amount_cents) }]
          : []),
      ];
      summary = `Criar negociação "${input.title}" na etapa "${stage}"`;
      normalizedPayload = {
        funnel: funnel.id,
        deal: {
          contact_id: input.contact_id,
          title: input.title,
          stage,
          amount_cents: input.amount_cents ?? null,
          next_contact: input.next_contact ?? null,
          next_action: input.next_action,
          notes: input.notes,
        },
      };
      beforeSnap = { summary: "Negociação não cadastrada", entityLabel: input.title, changes };
      afterSnap = { summary, entityLabel: input.title, changes };
      break;
    }

    case "update_deal_stage": {
      const input = parse(aiUpdateDealStageParamsSchema, rawParams);
      const changes: AiChangeDiffItem[] = [
        { field: "stage", label: "Etapa da negociação", before: "Etapa atual", after: input.stage },
      ];
      summary = `Mover negociação para a etapa "${input.stage}"`;
      normalizedPayload = { id: input.deal_id, revision: input.expected_revision, stage: input.stage };
      beforeSnap = { summary: "Etapa atual no funil", entityLabel: "Negociação", changes };
      afterSnap = { summary, entityLabel: "Negociação", changes };
      break;
    }

    case "create_proposal_document": {
      const input = parse(aiCreateProposalDocumentParamsSchema, rawParams);
      const changes: AiChangeDiffItem[] = [
        { field: "title", label: "Documento", before: "Nova proposta", after: input.title },
        { field: "client_name", label: "Cliente", before: "—", after: input.client_name },
        { field: "amount_cents", label: "Valor", before: "—", after: formatCentsPtBr(input.amount_cents) },
        { field: "expires_on", label: "Validade", before: "—", after: formatYmdPtBr(input.expires_on) },
      ];
      summary = `Salvar ${input.kind === "quote" ? "orçamento" : "proposta"} "${input.title}" (${formatCentsPtBr(input.amount_cents)})`;
      normalizedPayload = { document: input };
      beforeSnap = { summary: "Proposta ainda não salva", entityLabel: input.title, changes };
      afterSnap = { summary, entityLabel: input.title, changes };
      break;
    }
  }

  const expiresAt = new Date(Date.now() + AI_PROPOSAL_TTL_MINUTES * 60_000).toISOString();
  const auditRow = await insertAuditRow(access, {
    action_kind: "write",
    tool_name: toolName,
    status: "pending_confirmation",
    summary,
    payload: normalizedPayload,
    before_snapshot: beforeSnap as unknown as Record<string, unknown>,
    after_snapshot: afterSnap as unknown as Record<string, unknown>,
    owner_only: ownerOnly,
    expires_at: expiresAt,
  });

  const proposal = toProposal(auditRow);

  return {
    kind: "proposal",
    answer: `Preparei a proposta de alteração: **${summary}**. Nada foi gravado ainda — revise o antes e depois abaixo e clique em **Confirmar alteração** ou **Cancelar**.`,
    toolName,
    toolLabel: toolLabel(toolName),
    auditId: auditRow.id,
    cards: [],
    proposal,
    whatsappDraft: null,
    navigationLinks: [],
    engine: "operations",
  };
}

// --- Two-Step Execution (Step 2: Confirm or Cancel with full re-validation) ---

export async function decideAssistantProposal(
  org: string,
  rawProposalId: string,
  rawInput: unknown,
): Promise<AiProposalDecisionResult> {
  const proposalId = parse(z.uuid(), rawProposalId);
  const { decision } = parse(aiProposalDecisionSchema, rawInput);
  const access = await resolveAssistantAccess(org, "write");
  limitAssistantWrite(access.userId);

  const existing = verifiedAudit(
    await access.client
      .from("organization_ai_tool_audits")
      .select(auditColumns)
      .eq("organization_id", access.organizationId)
      .eq("id", proposalId)
      .maybeSingle()
      .overrideTypes<RawAuditRow | null, { merge: false }>(),
  );

  if (!existing) throw new ApiError("not_found");
  if (existing.action_kind !== "write" || !isWriteAiTool(existing.tool_name)) {
    throw new ApiError("invalid");
  }

  // Re-check RBAC strictly on confirm/cancel!
  if ((existing.owner_only && access.role !== "owner") || !canUseAiTool(access.role, existing.tool_name)) {
    throw new ApiError("forbidden");
  }

  if (existing.status === "expired") {
    throw new ApiError("proposal_expired");
  }
  if (existing.status !== "pending_confirmation") {
    throw new ApiError("proposal_already_decided");
  }

  const nowIso = new Date().toISOString();
  if (existing.expires_at && Date.parse(existing.expires_at) <= Date.now()) {
    await access.client
      .from("organization_ai_tool_audits")
      .update({ status: "expired", decided_at: nowIso, result_summary: "Proposta expirada antes da confirmação." })
      .eq("organization_id", access.organizationId)
      .eq("id", proposalId)
      .eq("status", "pending_confirmation");
    throw new ApiError("proposal_expired");
  }

  if (inFlightProposals.has(proposalId)) {
    throw new ApiError("proposal_already_decided");
  }
  inFlightProposals.add(proposalId);

  try {
    if (decision === "cancel") {
      const cancelled = verifiedAudit(
        await access.client
          .from("organization_ai_tool_audits")
          .update({
            status: "cancelled",
            decided_at: nowIso,
            result_summary: "Alteração cancelada pelo usuário antes da gravação.",
          })
          .eq("organization_id", access.organizationId)
          .eq("id", proposalId)
          .eq("status", "pending_confirmation")
          .select(auditColumns)
          .maybeSingle()
          .overrideTypes<RawAuditRow | null, { merge: false }>(),
      );
      if (!cancelled) throw new ApiError("proposal_already_decided");
      return {
        proposal: toProposal(cancelled),
        executed: false,
        resultSummary: cancelled.result_summary ?? "Alteração cancelada.",
        affectedRecordId: null,
        affectedHref: null,
      };
    }

    // Execute the exact approved payload via the real domain service!
    const execution = await executeApprovedProposal(access, existing);

    const confirmed = verifiedAudit(
      await access.client
        .from("organization_ai_tool_audits")
        .update({
          status: "confirmed",
          confirmed_by: access.userId,
          decided_at: nowIso,
          result_summary: execution.resultSummary.slice(0, 800),
        })
        .eq("organization_id", access.organizationId)
        .eq("id", proposalId)
        .eq("status", "pending_confirmation")
        .select(auditColumns)
        .maybeSingle()
        .overrideTypes<RawAuditRow | null, { merge: false }>(),
    );
    if (!confirmed) throw new ApiError("proposal_already_decided");

    return {
      proposal: toProposal(confirmed),
      executed: true,
      resultSummary: execution.resultSummary,
      affectedRecordId: execution.affectedRecordId,
      affectedHref: execution.affectedHref,
    };
  } finally {
    inFlightProposals.delete(proposalId);
  }
}

async function executeApprovedProposal(
  access: ResolvedAccess,
  row: RawAuditRow,
): Promise<{ resultSummary: string; affectedRecordId: string | null; affectedHref: string | null }> {
  const org = access.organizationId;
  const payload = row.payload ?? {};

  switch (row.tool_name as AiWriteToolName) {
    case "update_service_price": {
      const target = payload.target as { id: string; revision: number } | null;
      const value = payload.value as {
        name: string;
        duration_value: number;
        duration_unit: "hours" | "days";
        base_price_cents: number;
      };
      const saved = await writeCatalogSettings(org, {
        action: "save_service",
        value,
        ...(target ? { target } : {}),
      });
      if (target && payload.active_changed === true && typeof payload.active === "boolean") {
        await writeCatalogSettings(org, {
          action: "set_active",
          kind: "services",
          target: { id: saved.id, revision: target.revision + 1 },
          active: payload.active,
        });
      }
      return {
        resultSummary: `Serviço "${value.name}" atualizado para ${formatCentsPtBr(value.base_price_cents)} (${serviceDuration(value)}).`,
        affectedRecordId: saved.id,
        affectedHref: workspacePath("/app/settings/workspace", org),
      };
    }

    case "update_box": {
      const target = payload.target as { id: string; revision: number } | null;
      const value = payload.value as { name: string; description: string; display_order: number };
      const saved = await writeCatalogSettings(org, {
        action: "save_box",
        value,
        ...(target ? { target } : {}),
      });
      if (target && payload.active_changed === true && typeof payload.active === "boolean") {
        await writeCatalogSettings(org, {
          action: "set_active",
          kind: "boxes",
          target: { id: saved.id, revision: target.revision + 1 },
          active: payload.active,
        });
      }
      return {
        resultSummary: `Box "${value.name}" salvo com sucesso.`,
        affectedRecordId: saved.id,
        affectedHref: workspacePath("/app/settings/workspace", org),
      };
    }

    case "update_workspace_settings": {
      if (access.role !== "owner") throw new ApiError("forbidden");
      const values = parse(businessProfileInput, payload.values);
      const { capture_revision: _, ...record } = values;
      void _;
      const table = access.client.from("organization_business_profiles");
      const updated = await table.update(record).eq("organization_id", org).select("organization_id").maybeSingle();
      if (updated.error) {
        if (updated.error.code === "42501") throw new ApiError("forbidden");
        if (updated.error.code === "23514") throw new ApiError("invalid");
        throw new ApiError("unavailable");
      }
      if (!updated.data) {
        const inserted = await table.insert({ organization_id: org, ...record });
        if (inserted.error?.code === "42501") throw new ApiError("forbidden");
        if (inserted.error?.code === "23505") throw new ApiError("conflict");
        if (inserted.error) throw new ApiError("unavailable");
      }
      return {
        resultSummary: `Configurações de "${values.business_name}" atualizadas com sucesso.`,
        affectedRecordId: org,
        affectedHref: workspacePath("/app/settings/workspace", org),
      };
    }

    case "create_contact": {
      const contact = payload.contact as { name: string; phone: string; email: string; company: string; customer: boolean };
      const result = (await executeCommercial(org, {
        action: "create_contact",
        contact,
      })) as { id: string };
      return {
        resultSummary: `Cliente "${contact.name}" cadastrado com sucesso.`,
        affectedRecordId: result.id,
        affectedHref: workspacePath(`/app/sales/contacts?id=${result.id}`, org),
      };
    }

    case "link_vehicle": {
      const result = (await executeCommercial(org, {
        action: "link_vehicle",
        contact: payload.contact,
        vehicle: payload.vehicle,
      })) as { id: string };
      const v = payload.vehicle as { brand: string; model: string; identifier: string };
      return {
        resultSummary: `Veículo ${v.brand} ${v.model} (${v.identifier}) vinculado com sucesso.`,
        affectedRecordId: result.id,
        affectedHref: workspacePath(`/app/sales/contacts?id=${String(payload.contact)}`, org),
      };
    }

    case "create_studio_quote": {
      const result = (await executeCommercial(org, {
        action: "save_studio_quote",
        request: randomUUID(),
        contact: payload.contact,
        asset: payload.asset,
        title: payload.title,
        expires_on: payload.expires_on,
        lines: payload.lines,
      })) as { id: string };
      return {
        resultSummary: `Orçamento "${String(payload.title)}" salvo com sucesso.`,
        affectedRecordId: result.id,
        affectedHref: workspacePath("/app/sales/proposals?mode=quotes", org),
      };
    }

    case "create_reservation": {
      const result = await createAgendaReservation(org, payload.reservation);
      return {
        resultSummary: `Agendamento criado em ${result.reservation.resource_name}.`,
        affectedRecordId: result.id,
        affectedHref: workspacePath(`/app/agenda?reservationId=${result.id}`, org),
      };
    }

    case "transition_reservation": {
      const t = payload.transition as Record<string, unknown>;
      const reservationId = String(t.reservation_id);
      const { reservation_id: _, ...command } = t;
      void _;
      const result = await transitionAgendaReservation(org, reservationId, command);
      return {
        resultSummary: `Agendamento atualizado (${reservationStatusLabels[result.reservation.status]}).`,
        affectedRecordId: result.id,
        affectedHref: workspacePath(`/app/agenda?reservationId=${result.id}`, org),
      };
    }

    case "start_attendance": {
      const result = await startServiceAttendance(org, { reservation_id: payload.reservation_id });
      return {
        resultSummary: `Chegada registrada para ${result.attendance.contact_name} em ${result.attendance.resource_name}.`,
        affectedRecordId: result.id,
        affectedHref: workspacePath("/app", org),
      };
    }

    case "advance_attendance": {
      const adv = payload.advance as Record<string, unknown>;
      const attendanceId = String(adv.attendance_id);
      const { attendance_id: _, ...command } = adv;
      void _;
      const result = await advanceServiceAttendance(org, attendanceId, command);
      return {
        resultSummary: `Atendimento atualizado para "${attendanceStageLabels[result.attendance.stage]}".`,
        affectedRecordId: result.id,
        affectedHref: workspacePath("/app", org),
      };
    }

    case "update_maintenance_return": {
      const upd = payload.updateReturn as Record<string, unknown>;
      const returnId = String(upd.return_id);
      const { return_id: _, ...command } = upd;
      void _;
      const result = await updateMaintenanceReturn(org, returnId, command);
      return {
        resultSummary: `Retorno atualizado para "${maintenanceReturnStatusLabels[result.maintenance_return.status]}".`,
        affectedRecordId: result.id,
        affectedHref: workspacePath("/app", org),
      };
    }

    case "create_deal": {
      const result = (await executeCommercial(org, {
        action: "save_deal",
        funnel: payload.funnel,
        deal: payload.deal,
      })) as { id: string };
      const deal = payload.deal as { title: string; stage: string };
      return {
        resultSummary: `Negociação "${deal.title}" criada na etapa "${deal.stage}".`,
        affectedRecordId: result.id,
        affectedHref: workspacePath("/app/sales/opportunities", org),
      };
    }

    case "update_deal_stage": {
      const result = (await executeCommercial(org, {
        action: "move_deal",
        id: payload.id,
        revision: payload.revision,
        stage: payload.stage,
      })) as { id: string };
      return {
        resultSummary: `Negociação movida para a etapa "${String(payload.stage)}".`,
        affectedRecordId: result.id,
        affectedHref: workspacePath("/app/sales/opportunities", org),
      };
    }

    case "create_proposal_document": {
      const doc = payload.document as {
        contact_id?: string | null;
        deal_id?: string | null;
        kind: "proposal" | "quote";
        title: string;
        client_name: string;
        scope: string;
        items: string;
        terms: string;
        amount_cents: number;
        discount_cents: number;
        expires_on: string;
      };
      const result = (await executeCommercial(org, {
        action: "save_document",
        deal: doc.deal_id ?? undefined,
        contact: doc.contact_id ?? undefined,
        kind: doc.kind,
        request: randomUUID(),
        content: {
          title: doc.title,
          scope: doc.scope,
          items: doc.items,
          terms: doc.terms,
          brand: access.organizationName,
          client_name: doc.client_name,
          amount_cents: doc.amount_cents,
          discount_cents: doc.discount_cents,
          expires_on: doc.expires_on,
          logo: "",
        },
      })) as { id: string };
      return {
        resultSummary: `Documento "${doc.title}" salvo com sucesso.`,
        affectedRecordId: result.id,
        affectedHref: workspacePath("/app/sales/proposals", org),
      };
    }
  }
}

// --- Natural Language Chat Router (works with or without Gemini/FastAPI!) ---

function parseBrlCentsFromText(message: string): number | null {
  const match = message.match(/(?:r\$\s*|por\s+|para\s+)(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/i);
  if (!match) return null;
  const raw = match[1].trim();
  const normalized = raw.includes(",")
    ? raw.replace(/\./g, "").replace(",", ".")
    : raw.replace(/\.(?=\d{3}(?:\D|$))/g, "");
  const numeric = Number(normalized);
  if (!Number.isFinite(numeric) || numeric < 0 || numeric > 9_999_999) return null;
  return Math.round(numeric * 100);
}

async function tryFastApiChat(
  access: ResolvedAccess,
  message: string,
  screen: AiScreen,
): Promise<string | null> {
  if (!geminiTransport()) return null;
  const site = siteOrigin();
  const secret = process.env.SAINTS_AI_GATEWAY_SECRET;
  const backend = process.env.SAINTS_AI_BACKEND_URL;
  if (!site || !secret || secret.length < 32 || !backend) return null;

  try {
    const { data: { session } } = await access.client.auth.getSession();
    if (!session || session.user.id !== access.userId) return null;
    const response = await fetch(new URL("/api/v1/ai/chat", backend), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        "X-Saints-AI-Gateway": secret,
        "X-Saints-Frontend-Origin": site,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        request_id: randomUUID(),
        temporary: true,
        message,
        acknowledge_privacy: true,
        workspace_context: {
          organization_name: access.organizationName.slice(0, 80),
          segment: access.segment,
          role_label: aiRoleLabels[access.role],
          screen,
          available_modules: buildAvailableModules(access).map(item => item.label).slice(0, 8),
        },
      }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(25_000),
    });
    if (!response.ok) return null;
    const json = (await response.json()) as { data?: { answer?: string } };
    return typeof json?.data?.answer === "string" && json.data.answer.trim() ? json.data.answer.trim() : null;
  } catch {
    return null;
  }
}

async function handleNaturalChat(
  access: ResolvedAccess,
  message: string,
  screen: AiScreen,
  preferLlm: boolean,
): Promise<AiAssistantTurnResponse> {
  const norm = normalizeText(message);

  // 1. Owner-only write intents (price, box, workspace settings)
  const isPriceEditIntent =
    /(?:alterar|atualizar|mudar|aumentar|reduzir|reajustar|trocar|definir|editar)\b.*(?:preco|valor|tarifa)/.test(norm) ||
    /(?:preco|valor)\b.*(?:para|por)\s*r?\$?\s*\d/.test(norm);

  if (isPriceEditIntent) {
    if (!canUseAiTool(access.role, "update_service_price")) {
      throw new ApiError("forbidden");
    }
    if (access.segment === "estetica_automotiva") {
      const priceCents = parseBrlCentsFromText(message);
      const catalog = await readCatalogSettings(access.organizationId, 1, 1);
      const matches = catalog.services
        .filter((svc) => norm.includes(normalizeText(svc.name)))
        .sort((a, b) => normalizeText(b.name).length - normalizeText(a.name).length);
      const matched = matches[0];
      const matchedName = matched ? normalizeText(matched.name) : "";
      const ambiguous = matches.slice(1).some((svc) => normalizeText(svc.name) === matchedName || !matchedName.includes(normalizeText(svc.name)) || norm.replace(matchedName, " ").includes(normalizeText(svc.name)));
      if (matched && !ambiguous && priceCents !== null) {
        return createWriteProposal(access, "update_service_price", {
          service_id: matched.id,
          base_price_cents: priceCents,
        });
      }
      const listPreview = catalog.services.slice(0, 5).map(s => `${s.name} (${formatCentsPtBr(s.base_price_cents)})`).join(", ");
      return {
        kind: "answer",
        answer: ambiguous ? "Encontrei mais de um serviço no pedido. Informe apenas um serviço e o novo valor." : `Para criar uma proposta de alteração de preço com confirmação, informe o serviço e o novo valor (por exemplo: *"Atualizar preço de Polimento técnico para R$ 1.950"*). Serviços atuais: ${listPreview || "nenhum cadastrado"}.`,
        toolName: "update_service_price",
        toolLabel: toolLabel("update_service_price"),
        auditId: null,
        cards: [],
        proposal: null,
        whatsappDraft: null,
        navigationLinks: [{ label: "Abrir catálogo", href: workspacePath("/app/settings/workspace", access.organizationId) }],
        engine: "operations",
      };
    }
  }

  const isBoxEditIntent = /(?:criar|cadastrar|editar|alterar|atualizar|desativar)\s+(?:o\s+|um\s+)?box\b/.test(norm);
  if (isBoxEditIntent) {
    if (!canUseAiTool(access.role, "update_box")) {
      throw new ApiError("forbidden");
    }
    if (access.segment === "estetica_automotiva") {
      const nameMatch = message.match(/box\s+([A-Za-z0-9À-ÿ _-]{1,40})/i);
      const boxName = nameMatch ? `Box ${nameMatch[1].trim()}` : undefined;
      if (boxName) {
        return createWriteProposal(access, "update_box", { box_name: boxName });
      }
    }
  }

  const isSettingsEditIntent =
    /(?:alterar|atualizar|mudar|editar)\b.*(?:horario de funcionamento|perfil da empresa|configuracoes do workspace|endereco da empresa|pagina expressa)/.test(norm);
  if (isSettingsEditIntent) {
    if (!canUseAiTool(access.role, "update_workspace_settings")) {
      throw new ApiError("forbidden");
    }
    const hoursMatch = message.match(/para\s+(.{4,120})$/i);
    if (hoursMatch) {
      return createWriteProposal(access, "update_workspace_settings", {
        hours: hoursMatch[1].trim(),
      });
    }
  }

  // 2. Operational write intent: create client
  const createClientMatch = message.match(/(?:cadastrar|criar|adicionar)\s+(?:o\s+|a\s+)?cliente\s+([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ\s]{1,60})/i);
  if (createClientMatch) {
    if (!canUseAiTool(access.role, "create_contact")) {
      throw new ApiError("forbidden");
    }
    const rawName = createClientMatch[1].split(/(?:com telefone|telefone|whatsapp|,|\.)/i)[0].trim();
    const phoneMatch = message.match(/(\+?\d[\d\s().-]{8,18}\d)/);
    if (rawName.length >= 2) {
      return createWriteProposal(access, "create_contact", {
        name: rawName,
        phone: phoneMatch ? phoneMatch[1].trim() : "",
        customer: true,
      });
    }
  }

  // 3. WhatsApp draft intent
  if (/(?:whatsapp|mensagem|avisar|lembrar|escreva.*cliente|rascunho)/.test(norm) && !/(?:como funciona|como usar)/.test(norm)) {
    const kind: WhatsappDraftKind = norm.includes("retorno") || norm.includes("manutencao")
      ? "maintenance_return"
      : norm.includes("pronto") || norm.includes("retirada")
        ? "vehicle_ready"
        : norm.includes("orcamento") || norm.includes("proposta")
          ? "quote_follow_up"
          : norm.includes("agenda") || norm.includes("horario") || norm.includes("confirmar")
            ? "reservation_confirmation"
            : "general_contact";
    const forMatch = message.match(/(?:para|pro|pra)\s+([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ0-9\s]{1,40})/i);
    return buildWhatsAppDraft(access, {
      kind,
      ...(forMatch ? { query: forMatch[1].trim() } : {}),
    });
  }

  // 4. Software help / how-to intent
  if (/(?:como faco|como usar|como funciona|como cadastrar|onde fica|quais permissoes|recepcao pode|dono pode|o que e a saints|ajuda)/.test(norm)) {
    return runSoftwareHelp(access, message);
  }

  // 5. Org-scoped read & diagnostic intents
  if (/(?:\bjanela(?:s)?\s+livre(?:s)?\b|\bhorario(?:s)?\s+(?:livre(?:s)?|aberto(?:s)?|disponive(?:l|is)|vago(?:s)?)\b|\bvaga(?:s)?\s+(?:esta|nessa|na)\s+semana\b|\bonde\s+tenho\s+janela\b)/.test(norm)) {
    return executeReadTool(access, "diagnose_weekly_open_slots", {});
  }
  if (/(?:orcamento|orcamentos|proposta|propostas).*(?:sem\s*resposta|sem\s*decisao|sem\s*retorno|parado|aguardando\s+(?:resposta|decisao|retorno)|ha\s*(?:\+?\s*3|mais\s*de\s*3|3\+?)\s*dias)|sem\s*resposta\s*ha\s*\+?\s*3\s*dias/.test(norm)) {
    return executeReadTool(access, "diagnose_stale_quotes", {});
  }
  if (/(?:hoje|nos boxes|em execucao|andamento|resumo do dia|resumo operacional)/.test(norm)) {
    return executeReadTool(access, "read_today_summary", {});
  }
  if (/(?:agenda|agendamento|agendamentos|reservas|semana|horarios)/.test(norm)) {
    return executeReadTool(access, "read_agenda", { view: norm.includes("semana") ? "week" : "day" });
  }
  if (/(?:orcamento|orcamentos|proposta|propostas)/.test(norm)) {
    return executeReadTool(access, "read_quotes", {});
  }
  if (/(?:retorno|retornos|manutencao|follow-up|followup)/.test(norm)) {
    return executeReadTool(access, "read_returns", {});
  }
  if (/(?:catalogo|servicos|precos|tabela|boxes)/.test(norm)) {
    return executeReadTool(access, "read_catalog", {});
  }
  if (/(?:cliente|clientes|veiculo|veiculos|placa|contatos)/.test(norm)) {
    return executeReadTool(access, "read_clients", {});
  }
  if (/(?:funil|negociacao|negociacoes|oportunidade|oportunidades)/.test(norm)) {
    return executeReadTool(access, "read_deals", {});
  }
  if (/(?:perfil da empresa|configuracao|configuracoes|minha empresa|pagina expressa)/.test(norm)) {
    return executeReadTool(access, "read_workspace_profile", {});
  }

  // 6. Optional FastAPI/Gemini conversational answer (when backend is configured & running)
  if (preferLlm) {
    const llmAnswer = await tryFastApiChat(access, message, screen);
    if (llmAnswer) {
      const auditId = await logNonBlockingAudit(access, {
        action_kind: "read",
        tool_name: "software_help",
        status: "executed",
        summary: `Conversa contextualizada (${screen}): ${message.slice(0, 100)}`,
        result_summary: llmAnswer.slice(0, 240),
      });
      return {
        kind: "answer",
        answer: llmAnswer,
        toolName: null,
        toolLabel: "Saints IA",
        auditId,
        cards: [],
        proposal: null,
        whatsappDraft: null,
        navigationLinks: buildAvailableModules(access).slice(0, 3).map(m => ({ label: m.label, href: m.href })),
        engine: "gemini_gateway",
      };
    }
  }

  // 7. Honest, grounded operational fallback when no external LLM is running
  const modules = buildAvailableModules(access).map(item => item.label).join(", ");
  return {
    kind: "answer",
    answer: `Estou conectada ao workspace **${access.organizationName}** (${aiRoleLabels[access.role]}). Posso consultar dados reais (${modules}), preparar rascunhos de WhatsApp, explicar como usar a Saints ou propor alterações com confirmação humana em 2 etapas. Experimente pedir *"Resumo de hoje"*, *"Mostre os orçamentos"*, *"Prepare um WhatsApp de retorno"* ou *"Como funcionam as permissões?"*.`,
    toolName: null,
    toolLabel: "Saints IA",
    auditId: null,
    cards: [],
    proposal: null,
    whatsappDraft: null,
    navigationLinks: buildAvailableModules(access).slice(0, 3).map(m => ({ label: m.label, href: m.href })),
    engine: "operations",
  };
}

// --- Public Service Entrypoints ---

export async function readAssistantBootstrap(org: string): Promise<AiWorkspaceBootstrap> {
  const access = await resolveAssistantAccess(org, "read");
  limitAssistantRead(access.userId);

  const [auditsRes, mediaState, counts] = await Promise.all([
    access.client
      .from("organization_ai_tool_audits")
      .select(auditColumns)
      .eq("organization_id", access.organizationId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(25)
      .overrideTypes<RawAuditRow[], { merge: false }>(),
    readOrgMediaLibrary(org, { limit: 12 }),
    computeWorkspaceCounts(access),
  ]);

  const rawAudits =
    auditsRes.error && ["42P01", "PGRST205"].includes(auditsRes.error.code ?? "")
      ? []
      : (verifiedAudit(auditsRes) ?? []);

  const nowMs = Date.now();
  const pendingProposals = rawAudits
    .filter(
      row =>
        row.action_kind === "write" &&
        row.status === "pending_confirmation" &&
        (!row.expires_at || Date.parse(row.expires_at) > nowMs),
    )
    .map(toProposal);

  const mediaStatus = mediaProviderStatus();

  const context: AiWorkspaceContextSummary = {
    organizationId: access.organizationId,
    organizationName: access.organizationName,
    segment: access.segment,
    role: access.role,
    roleLabel: aiRoleLabels[access.role],
    timeZone: access.timeZone,
    capabilities: {
      canRead: true,
      canWriteOperational: access.role === "owner" || access.role === "admin" || access.role === "member",
      canWriteOwnerOnly: access.role === "owner",
      canGenerateMedia: canUseAiTool(access.role, "generate_image"),
      canPrepareWhatsApp: canUseAiTool(access.role, "prepare_whatsapp_draft"),
    },
    availableModules: buildAvailableModules(access),
    quickActions: buildQuickActions(access),
    summaryCounts: counts,
  };

  return {
    context,
    pendingProposals,
    recentAudits: rawAudits.map(toAuditRecord),
    mediaLibrary: mediaState.assets,
    mediaQuota: mediaState.quota,
    providerStatus: {
      chatEngine: geminiTransport() ? "gemini_gateway" : "local_operations",
      mediaMode: mediaStatus.mode,
      mediaNotice: mediaStatus.notice,
    },
  };
}

async function computeWorkspaceCounts(access: ResolvedAccess) {
  const org = access.organizationId;
  const contactsPromise = access.client
    .from("commercial_contacts")
    .select("id")
    .eq("organization_id", org)
    .is("archived_at", null)
    .limit(100)
    .then(res => (res.error ? 0 : (res.data?.length ?? 0)), () => 0);

  if (access.segment === "estetica_automotiva") {
    const [clients, services, boxes, quotes, todayBoard] = await Promise.all([
      contactsPromise,
      readActiveCatalog(org, "services").then(rows => rows.length, () => 0),
      readActiveCatalog(org, "boxes").then(rows => rows.length, () => 0),
      readStudioQuotes(org, { page: 1 }).then(
        res => res.rows.filter(r => r.status === "draft" || r.status === "sent").length,
        () => 0,
      ),
      readStudioTodayBoard(org, { date: workspaceDate(access.timeZone) }).catch(() => null),
    ]);
    return {
      clients,
      services,
      boxes,
      openQuotesOrDeals: quotes,
      pendingReturns: todayBoard?.summary.pendingReturns ?? 0,
      todayReservations: todayBoard?.summary.vehiclesInBoxes ?? 0,
    };
  }

  const [clients, deals, followUps] = await Promise.all([
    contactsPromise,
    commercialListing(org, { view: "opportunities", page: 1 }).then(res => res.rows.length, () => 0),
    commercialListing(org, { view: "follow-ups", page: 1 }).then(res => res.rows.length, () => 0),
  ]);
  return {
    clients,
    services: 0,
    boxes: 0,
    openQuotesOrDeals: deals,
    pendingReturns: followUps,
    todayReservations: 0,
  };
}

export async function runAssistantTurn(org: string, rawInput: unknown): Promise<AiAssistantTurnResponse> {
  const request = parse(aiAssistantRequestSchema, rawInput);
  const access = await resolveAssistantAccess(org, "read");
  limitAssistantWrite(access.userId);

  if (request.mode === "help") {
    return runSoftwareHelp(access, request.question);
  }

  if (request.mode === "chat") {
    return handleNaturalChat(access, request.message, request.screen, request.prefer_llm);
  }

  // Explicit tool dispatch
  if (request.tool === "software_help") {
    const question = typeof request.params.question === "string" && request.params.question.trim()
      ? request.params.question.trim()
      : "Como usar a Saints?";
    return runSoftwareHelp(access, question);
  }

  if (request.tool === "prepare_whatsapp_draft") {
    return buildWhatsAppDraft(access, request.params);
  }

  if (isWriteAiTool(request.tool)) {
    return createWriteProposal(access, request.tool, request.params);
  }

  return executeReadTool(access, request.tool as AiReadToolName, request.params);
}
