"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import ReactMarkdown from "react-markdown";
import {
  ArrowUpRight,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Film,
  History,
  Image as ImageIcon,
  MessageSquare,
  RefreshCw,
  SendHorizontal,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/controls";
import { workspacePath, type WorkspaceSegment } from "@/features/workspace/command-catalog";
import { workspaceTimeZone } from "@/features/crm/follow-ups";
import {
  AI_MEDIA_LIMIT_IMAGES_30D,
  AI_MEDIA_LIMIT_VIDEOS_30D,
  aiAuditStatusLabels,
  aiMediaAspectRatios,
  aiRoleLabels,
  buildAiWhatsAppUrl,
  type AiAssistantTurnResponse,
  type AiMediaAspectRatio,
  type AiMediaAsset,
  type AiMediaKind,
  type AiMediaQuota,
  type AiProposal,
  type AiProposalDecisionResult,
  type AiQuickAction,
  type AiReadDataCardAction,
  type AiScreen,
  type AiToolAuditRecord,
  type AiWhatsAppDraft,
  type AiWorkspaceBootstrap,
  type AiWorkspaceRole,
  type AiWorkspaceSegment,
  type WhatsappDraftKind,
} from "./ai-operations-contract";
import "@/styles/saints-ai-ops.css";

type OpsTab = "conversation" | "whatsapp" | "media" | "audit";

type ConversationEntry = {
  id: string;
  prompt: string;
  response: AiAssistantTurnResponse;
  decisionSummary?: string;
  affectedHref?: string | null;
};

export type OperationalAssistantPanelProps = {
  organizationId: string;
  organizationName: string;
  segment?: WorkspaceSegment | "geral";
  role?: AiWorkspaceRole;
  screen?: AiScreen;
  pathname?: string;
  variant?: "page" | "drawer";
  onNavigate?: () => void;
};

const screenLabels: Record<AiScreen, string> = {
  assistant: "Saints IA",
  today: "Hoje",
  agenda: "Agenda",
  quotes: "Orçamentos e propostas",
  clients: "Clientes e veículos",
  sales: "Vendas",
  settings: "Configurações",
  media: "Mídia",
  other: "Workspace",
};

const displayRoleLabels: Record<AiWorkspaceRole, string> = {
  owner: "Dono",
  admin: "Administrador",
  member: "Recepção",
  viewer: "Leitura",
};

const aspectRatioLabels: Record<AiMediaAspectRatio, string> = {
  "1:1": "1:1 (Quadrado)",
  "4:5": "4:5 (Retrato)",
  "9:16": "9:16 (Vertical)",
  "16:9": "16:9 (Horizontal)",
};

const whatsappKindLabels: Record<WhatsappDraftKind, string> = {
  general_contact: "Contato geral",
  quote_follow_up: "Retorno de orçamento",
  reservation_confirmation: "Confirmação de agendamento",
  vehicle_ready: "Veículo pronto",
  maintenance_return: "Retorno de manutenção",
};

export function inferAiScreen(pathname?: string): AiScreen {
  if (!pathname) return "assistant";
  if (pathname.startsWith("/app/assistant")) return "assistant";
  if (pathname === "/app") return "today";
  if (pathname.startsWith("/app/agenda")) return "agenda";
  if (pathname.startsWith("/app/sales/proposals") || pathname.startsWith("/app/crm")) return "quotes";
  if (pathname.startsWith("/app/sales/contacts")) return "clients";
  if (pathname.startsWith("/app/sales")) return "sales";
  if (pathname.startsWith("/app/settings")) return "settings";
  return "other";
}

function defaultQuickActions(segment: AiWorkspaceSegment): AiQuickAction[] {
  if (segment === "estetica_automotiva") {
    return [
      {
        id: "help-agenda",
        label: "Como usar a agenda por box?",
        description: "Guia rápido de reservas e bloqueios",
        category: "help",
        prompt: "Como usar a agenda por box?",
      },
      {
        id: "read-today",
        label: "Conferir agenda de hoje",
        description: "Boxes ocupados e horários",
        category: "read",
        prompt: "Conferir agenda de hoje",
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
        id: "read-quotes",
        label: "Listar orçamentos e preços",
        description: "Catálogo e pedidos abertos",
        category: "read",
        prompt: "Listar orçamentos e preços",
      },
      {
        id: "whatsapp",
        label: "Preparar WhatsApp",
        description: "Rascunho editável para o cliente",
        category: "whatsapp",
        prompt: "Preparar mensagem de WhatsApp para o cliente",
      },
      {
        id: "edit-price",
        label: "Editar preço de serviço",
        description: "Prévia Antes/Depois antes de salvar",
        category: "write_owner_only",
        prompt: "Alterar preço do serviço de polimento para R$ 1.850,00",
        ownerOnly: true,
      },
    ];
  }
  return [
    {
      id: "help-general",
      label: "Como usar a Saints no meu espaço?",
      description: "Orientação rápida sobre os módulos",
      category: "help",
      prompt: "Como usar a Saints no meu espaço?",
    },
    {
      id: "read-clients",
      label: "Listar clientes e contatos",
      description: "Consultar cadastros ativos",
      category: "read",
      prompt: "Listar clientes e contatos",
    },
    {
      id: "read-deals",
      label: "Listar negociações e propostas",
      description: "Resumo do funil e propostas",
      category: "read",
      prompt: "Listar negociações e propostas",
    },
    {
      id: "whatsapp-general",
      label: "Preparar WhatsApp",
      description: "Rascunho editável para contato",
      category: "whatsapp",
      prompt: "Preparar mensagem de WhatsApp para o cliente",
    },
    {
      id: "edit-settings",
      label: "Editar configurações do espaço",
      description: "Prévia Antes/Depois antes de salvar",
      category: "write_owner_only",
      prompt: "Atualizar horário de atendimento do workspace para Seg a Sex 08h às 18h",
      ownerOnly: true,
    },
  ];
}

function formatDateTime(value: string, timeZone: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  const options = { dateStyle: "short", timeStyle: "short" } as const;
  try {
    return new Intl.DateTimeFormat("pt-BR", { ...options, timeZone }).format(date);
  } catch {
    return new Intl.DateTimeFormat("pt-BR", { ...options, timeZone: workspaceTimeZone }).format(date);
  }
}

async function parseApiError(response: Response): Promise<string> {
  const payload = await response.json().catch(() => null);
  const serverMessage = typeof payload?.error?.message === "string" ? payload.error.message : "";
  if (serverMessage) return serverMessage;
  if (response.status === 403) return "Seu perfil não tem permissão para esta alteração. Apenas o dono pode editar preços ou configurações do workspace.";
  if (response.status === 409) return "Conflito detectado ao aplicar a ação. Verifique o horário ou atualize os dados e tente novamente.";
  if (response.status === 410) return "Esta prévia expirou. Gere uma nova prévia antes de confirmar.";
  if (response.status === 429) return "Limite de geração de mídia atingido para este período.";
  if (response.status === 503) return "Provedor indisponível ou não configurado neste ambiente.";
  return "Não foi possível concluir a solicitação. Tente novamente.";
}

function fileExtensionForMime(mimeType: string, kind: AiMediaKind): string {
  if (mimeType.includes("svg")) return "svg";
  if (mimeType.includes("png")) return "png";
  if (mimeType.includes("jpeg") || mimeType.includes("jpg")) return "jpg";
  if (mimeType.includes("webp")) return "webp";
  if (mimeType.includes("mp4")) return "mp4";
  if (mimeType.includes("webm")) return "webm";
  return kind === "video" ? "svg" : "png";
}

function sanitizeFilename(title: string): string {
  return title
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48) || "saints-ia-ativo";
}

function WhatsAppDraftCard({ draft }: { draft: AiWhatsAppDraft }) {
  const fieldId = useId();
  const [text, setText] = useState(draft.message);
  const [copied, setCopied] = useState(false);

  const liveUrl = useMemo(() => buildAiWhatsAppUrl(draft.phone, text), [draft.phone, text]);

  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section
      className="saints-ai-whatsapp-card"
      aria-label={`Rascunho de mensagem para WhatsApp · ${draft.recipientName} (${draft.auditId.slice(0, 8)})`}
    >
      <div className="saints-ai-proposal-head">
        <h3>Rascunho de WhatsApp</h3>
        <span className="saints-ai-pill saints-ai-pill--secondary">{draft.contextLabel}</span>
      </div>
      <div className="saints-ai-whatsapp-meta">
        <span>Destinatário: <strong>{draft.recipientName}</strong></span>
        <span>Telefone: <strong>{draft.phone || "Não informado"}</strong></span>
      </div>
      <div className="saints-ai-form">
        <label htmlFor={fieldId}>
          Mensagem editável
          <textarea
            id={fieldId}
            rows={4}
            value={text}
            onChange={event => setText(event.target.value)}
          />
        </label>
      </div>
      <div className="sa-actions">
        {liveUrl ? (
          <a
            className="button primary"
            href={liveUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink size={15} aria-hidden="true" />
            Abrir no WhatsApp
          </a>
        ) : (
          <p role="alert" className="saints-ai-alert">
            Cadastre um telefone válido com DDD para abrir a conversa no WhatsApp.
          </p>
        )}
        <Button variant="secondary" onClick={() => void copyMessage()}>
          {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
          {copied ? "Mensagem copiada" : "Copiar mensagem"}
        </Button>
      </div>
      <p className="saints-ai-whatsapp-notice">
        Nenhuma mensagem é enviada automaticamente. Revise o texto antes de abrir o WhatsApp.
      </p>
    </section>
  );
}

function ProposalCard({
  proposal,
  deciding,
  decisionSummary,
  affectedHref,
  onDecision,
  onNavigate,
}: {
  proposal: AiProposal;
  deciding: boolean;
  decisionSummary?: string;
  affectedHref?: string | null;
  onDecision: (proposalId: string, decision: "confirm" | "cancel") => void;
  onNavigate?: () => void;
}) {
  const isPending = proposal.status === "pending_confirmation";
  return (
    <section
      className="saints-ai-proposal"
      aria-label={`Prévia da alteração: ${proposal.tool_label} (${proposal.id.slice(0, 8)})`}
    >
      <div className="saints-ai-proposal-head">
        <h3>Prévia da alteração · {proposal.tool_label}</h3>
        <span className="saints-ai-pill">
          <ShieldCheck size={14} aria-hidden="true" />
          {aiAuditStatusLabels[proposal.status]}
        </span>
      </div>
      <p className="saints-ai-status">{proposal.summary}</p>
      {proposal.changes.length > 0 && (
        <ul className="saints-ai-diff-list" aria-label="Comparação antes e depois">
          {proposal.changes.map(change => (
            <li key={`${change.field}:${change.label}`} className="saints-ai-diff-row">
              <div className="saints-ai-diff-cell">
                <span>Campo</span>
                <strong>{change.label}</strong>
              </div>
              <div className="saints-ai-diff-cell">
                <span>Antes</span>
                <strong className="saints-ai-diff-before">{change.before ?? "Não definido"}</strong>
              </div>
              <div className="saints-ai-diff-cell">
                <span>Depois</span>
                <strong>{change.after ?? "Sem alteração"}</strong>
              </div>
            </li>
          ))}
        </ul>
      )}
      {isPending ? (
        <>
          <p className="saints-ai-status">
            Nenhuma alteração foi aplicada ainda. Confirme para gravar no workspace.
          </p>
          <div className="sa-actions">
            <Button
              variant="primary"
              disabled={deciding}
              onClick={() => onDecision(proposal.id, "confirm")}
            >
              <Check size={15} aria-hidden="true" />
              {deciding ? "Confirmando…" : "Confirmar ação"}
            </Button>
            <Button
              variant="secondary"
              disabled={deciding}
              onClick={() => onDecision(proposal.id, "cancel")}
            >
              <X size={15} aria-hidden="true" />
              Cancelar
            </Button>
          </div>
        </>
      ) : (
        <div className="sa-actions">
          <p role="status" className="saints-ai-status">
            {decisionSummary ?? proposal.result_summary ?? aiAuditStatusLabels[proposal.status]}
          </p>
          {affectedHref && (
            <Link prefetch={false} href={affectedHref} className="saints-ai-link" onClick={onNavigate}>
              Abrir registro atualizado
              <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          )}
        </div>
      )}
    </section>
  );
}

export function OperationalAssistantPanel({
  organizationId,
  organizationName,
  segment: initialSegment,
  role: initialRole = "owner",
  screen: explicitScreen,
  pathname,
  variant = "page",
  onNavigate,
}: OperationalAssistantPanelProps) {
  const baseId = useId();
  const resolvedScreen = explicitScreen ?? inferAiScreen(pathname);
  const [activeTab, setActiveTab] = useState<OpsTab>("conversation");
  const [bootstrap, setBootstrap] = useState<AiWorkspaceBootstrap | null>(null);
  const [loadingBootstrap, setLoadingBootstrap] = useState(true);
  const [prompt, setPrompt] = useState("");
  const [sending, setSending] = useState(false);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [turns, setTurns] = useState<ConversationEntry[]>([]);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [minimized, setMinimized] = useState(false);

  // WhatsApp composer state
  const [activeDraft, setActiveDraft] = useState<AiWhatsAppDraft | null>(null);
  const [waKind, setWaKind] = useState<WhatsappDraftKind>("general_contact");
  const [waQuery, setWaQuery] = useState("");
  const [waNote, setWaNote] = useState("");
  const [preparingWa, setPreparingWa] = useState(false);

  // Media generator state
  const [mediaKind, setMediaKind] = useState<AiMediaKind>("image");
  const [mediaPrompt, setMediaPrompt] = useState("");
  const [mediaAspect, setMediaAspect] = useState<AiMediaAspectRatio>("1:1");
  const [mediaTitle, setMediaTitle] = useState("");
  const [generatingMedia, setGeneratingMedia] = useState(false);
  const [savingAssetId, setSavingAssetId] = useState<string | null>(null);
  const [latestMedia, setLatestMedia] = useState<AiMediaAsset | null>(null);
  const [mediaLibrary, setMediaLibrary] = useState<AiMediaAsset[]>([]);
  const [mediaQuota, setMediaQuota] = useState<AiMediaQuota>({
    windowDays: 30,
    imagesUsed: 0,
    imagesLimit: AI_MEDIA_LIMIT_IMAGES_30D,
    videosUsed: 0,
    videosLimit: AI_MEDIA_LIMIT_VIDEOS_30D,
    providerMode: "simulated",
    providerConfigured: false,
  });

  const promptRef = useRef<HTMLTextAreaElement>(null);
  const tabRefs = useRef<Record<OpsTab, HTMLButtonElement | null>>({
    conversation: null,
    whatsapp: null,
    media: null,
    audit: null,
  });

  const activeSegment: AiWorkspaceSegment =
    bootstrap?.context.segment ?? (initialSegment === "estetica_automotiva" ? "estetica_automotiva" : "geral");
  const activeRole: AiWorkspaceRole = bootstrap?.context.role ?? initialRole;
  const workspaceTitle = bootstrap?.context.organizationName ?? organizationName;
  const timeZone = bootstrap?.context.timeZone ?? workspaceTimeZone;
  const segmentPillLabel = activeSegment === "estetica_automotiva" ? "Estética Automotiva" : "Saints geral";
  const rolePillLabel = displayRoleLabels[activeRole];

  const fetchBootstrapData = useCallback(
    async (signal?: AbortSignal): Promise<AiWorkspaceBootstrap> => {
      const response = await fetch(`/api/v1/organizations/${organizationId}/assistant`, {
        cache: "no-store",
        signal,
      });
      if (!response.ok) {
        throw new Error(await parseApiError(response));
      }
      const payload = (await response.json()) as { data: AiWorkspaceBootstrap };
      return payload.data;
    },
    [organizationId],
  );

  const loadBootstrap = useCallback(async () => {
    setLoadingBootstrap(true);
    try {
      const data = await fetchBootstrapData();
      setBootstrap(data);
      setMediaLibrary(data.mediaLibrary);
      setMediaQuota(data.mediaQuota);
    } catch (reason) {
      setError((reason as Error).message || "Não foi possível carregar o painel operacional da Saints IA.");
    } finally {
      setLoadingBootstrap(false);
    }
  }, [fetchBootstrapData]);

  useEffect(() => {
    const controller = new AbortController();
    fetchBootstrapData(controller.signal)
      .then(data => {
        if (controller.signal.aborted) return;
        setBootstrap(data);
        setMediaLibrary(data.mediaLibrary);
        setMediaQuota(data.mediaQuota);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setError((reason as Error).message || "Não foi possível carregar o painel operacional da Saints IA.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingBootstrap(false);
        }
      });
    return () => controller.abort();
  }, [fetchBootstrapData]);

  const quickActions = useMemo(() => {
    const serverActions = bootstrap?.context.quickActions;
    return serverActions && serverActions.length > 0 ? serverActions : defaultQuickActions(activeSegment);
  }, [bootstrap?.context.quickActions, activeSegment]);

  async function submitPrompt(messageText: string) {
    const trimmed = messageText.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setError("");
    setStatusMessage("Consultando o workspace…");
    try {
      const response = await fetch(`/api/v1/organizations/${organizationId}/assistant`, {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "chat",
          message: trimmed,
          screen: resolvedScreen,
          prefer_llm: true,
        }),
      });
      if (!response.ok) {
        throw new Error(await parseApiError(response));
      }
      const payload = (await response.json()) as { data: AiAssistantTurnResponse };
      const turn: ConversationEntry = {
        id: crypto.randomUUID(),
        prompt: trimmed,
        response: payload.data,
      };
      setTurns(previous => [turn, ...previous]);
      if (payload.data.whatsappDraft) {
        setActiveDraft(payload.data.whatsappDraft);
      }
      setPrompt("");
      setStatusMessage(
        payload.data.proposal
          ? "Prévia pronta. Confirme ou cancele antes de gravar."
          : payload.data.whatsappDraft
            ? "Rascunho de WhatsApp pronto para revisão."
            : "Resposta pronta.",
      );
      void loadBootstrap();
    } catch (reason) {
      setStatusMessage("");
      setError((reason as Error).message);
    } finally {
      setSending(false);
    }
  }

  function handlePromptSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitPrompt(prompt);
  }

  async function runCardAction(action: AiReadDataCardAction, cardTitle: string) {
    if (sending) return;
    setSending(true);
    setError("");
    setStatusMessage("Preparando rascunho de WhatsApp…");
    try {
      const response = await fetch(`/api/v1/organizations/${organizationId}/assistant`, {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "tool",
          tool: action.tool,
          params: action.params,
          screen: resolvedScreen,
        }),
      });
      if (!response.ok) {
        throw new Error(await parseApiError(response));
      }
      const payload = (await response.json()) as { data: AiAssistantTurnResponse };
      const turn: ConversationEntry = {
        id: crypto.randomUUID(),
        prompt: `Preparar WhatsApp — ${cardTitle}`,
        response: payload.data,
      };
      setTurns(previous => [turn, ...previous]);
      if (payload.data.whatsappDraft) {
        setActiveDraft(payload.data.whatsappDraft);
      }
      setStatusMessage(
        payload.data.whatsappDraft
          ? "Rascunho de WhatsApp pronto para revisão."
          : payload.data.answer,
      );
      void loadBootstrap();
    } catch (reason) {
      setStatusMessage("");
      setError((reason as Error).message);
    } finally {
      setSending(false);
    }
  }

  async function decideProposal(proposalId: string, decision: "confirm" | "cancel") {
    if (decidingId) return;
    setDecidingId(proposalId);
    setError("");
    setStatusMessage(decision === "confirm" ? "Confirmando alteração…" : "Cancelando prévia…");
    try {
      const response = await fetch(
        `/api/v1/organizations/${organizationId}/assistant/proposals/${proposalId}`,
        {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision }),
        },
      );
      if (!response.ok) {
        throw new Error(await parseApiError(response));
      }
      const payload = (await response.json()) as { data: AiProposalDecisionResult };
      setTurns(previous =>
        previous.map(entry =>
          entry.response.proposal?.id === proposalId
            ? {
                ...entry,
                response: { ...entry.response, proposal: payload.data.proposal },
                decisionSummary: payload.data.resultSummary,
                affectedHref: payload.data.affectedHref,
              }
            : entry,
        ),
      );
      setBootstrap(previous =>
        previous
          ? {
              ...previous,
              pendingProposals: previous.pendingProposals.filter(item => item.id !== proposalId),
            }
          : previous,
      );
      setStatusMessage(payload.data.resultSummary);
      void loadBootstrap();
    } catch (reason) {
      setStatusMessage("");
      setError((reason as Error).message);
    } finally {
      setDecidingId(null);
    }
  }

  async function handlePrepareWhatsApp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (preparingWa) return;
    setPreparingWa(true);
    setError("");
    setStatusMessage("Preparando rascunho de WhatsApp…");
    try {
      const params: Record<string, unknown> = { kind: waKind };
      if (waQuery.trim()) params.query = waQuery.trim();
      if (waNote.trim()) params.custom_note = waNote.trim();
      const response = await fetch(`/api/v1/organizations/${organizationId}/assistant`, {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "tool",
          tool: "prepare_whatsapp_draft",
          params,
          screen: resolvedScreen,
        }),
      });
      if (!response.ok) {
        throw new Error(await parseApiError(response));
      }
      const payload = (await response.json()) as { data: AiAssistantTurnResponse };
      if (payload.data.whatsappDraft) {
        setActiveDraft(payload.data.whatsappDraft);
        setStatusMessage("Rascunho de WhatsApp pronto para revisão.");
      } else {
        setStatusMessage(payload.data.answer);
      }
      void loadBootstrap();
    } catch (reason) {
      setStatusMessage("");
      setError((reason as Error).message);
    } finally {
      setPreparingWa(false);
    }
  }

  async function handleGenerateMedia(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (generatingMedia || mediaPrompt.trim().length < 4) return;
    setGeneratingMedia(true);
    setError("");
    setStatusMessage(mediaKind === "image" ? "Gerando foto…" : "Gerando vídeo…");
    try {
      const response = await fetch(`/api/v1/organizations/${organizationId}/assistant/media`, {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: mediaKind,
          prompt: mediaPrompt.trim(),
          aspect_ratio: mediaAspect,
          title: mediaTitle.trim() || undefined,
        }),
      });
      if (!response.ok) {
        throw new Error(await parseApiError(response));
      }
      const payload = (await response.json()) as { data: { asset: AiMediaAsset; quota: AiMediaQuota } };
      setLatestMedia(payload.data.asset);
      setMediaQuota(payload.data.quota);
      setMediaLibrary(previous => [payload.data.asset, ...previous.filter(item => item.id !== payload.data.asset.id)]);
      setStatusMessage(
        payload.data.asset.provider_mode === "simulated"
          ? "Prévia gerada em modo demonstração (simulado)."
          : "Mídia gerada com sucesso.",
      );
      void loadBootstrap();
    } catch (reason) {
      setStatusMessage("");
      setError((reason as Error).message);
    } finally {
      setGeneratingMedia(false);
    }
  }

  async function handleSaveAsset(asset: AiMediaAsset) {
    if (savingAssetId || asset.saved_to_library) return;
    setSavingAssetId(asset.id);
    setError("");
    try {
      const response = await fetch(
        `/api/v1/organizations/${organizationId}/assistant/media/${asset.id}`,
        {
          method: "PATCH",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ saved_to_library: true }),
        },
      );
      if (!response.ok) {
        throw new Error(await parseApiError(response));
      }
      const payload = (await response.json()) as { data: { asset: AiMediaAsset } };
      setLatestMedia(previous => (previous?.id === asset.id ? payload.data.asset : previous));
      setMediaLibrary(previous =>
        previous.map(item => (item.id === asset.id ? payload.data.asset : item)),
      );
      setStatusMessage("Ativo salvo na biblioteca da organização.");
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setSavingAssetId(null);
    }
  }

  const tabs: Array<{ id: OpsTab; label: string }> = [
    { id: "conversation", label: "Conversa e comandos" },
    { id: "whatsapp", label: "WhatsApp" },
    { id: "media", label: "Criar foto e vídeo" },
    { id: "audit", label: "Auditoria" },
  ];

  function handleTabKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const order: OpsTab[] = ["conversation", "whatsapp", "media", "audit"];
    const currentIndex = order.indexOf(activeTab);
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      const nextIndex =
        event.key === "ArrowRight"
          ? (currentIndex + 1) % order.length
          : (currentIndex - 1 + order.length) % order.length;
      const nextTab = order[nextIndex];
      setActiveTab(nextTab);
      tabRefs.current[nextTab]?.focus();
    }
  }

  const pendingNotInTurns = useMemo(() => {
    const shownIds = new Set(turns.map(entry => entry.response.proposal?.id).filter(Boolean));
    return (bootstrap?.pendingProposals ?? []).filter(item => !shownIds.has(item.id));
  }, [bootstrap?.pendingProposals, turns]);

  const savedAssets = useMemo(
    () => mediaLibrary.filter(item => item.saved_to_library),
    [mediaLibrary],
  );

  const canGenerateMedia = bootstrap ? bootstrap.context.capabilities.canGenerateMedia : activeRole !== "viewer";
  const canPrepareWhatsApp = bootstrap ? bootstrap.context.capabilities.canPrepareWhatsApp : activeRole !== "viewer";
  const audits: AiToolAuditRecord[] = bootstrap?.recentAudits ?? [];

  return (
    <section
      className={[
        "saints-ai-ops",
        variant === "drawer" ? "saints-ai-ops--drawer" : "",
        minimized ? "saints-ai-ops--minimized" : "",
      ].filter(Boolean).join(" ")}
      aria-labelledby={`${baseId}-heading`}
    >
      <div className="saints-ai-ops-header">
        <div className="saints-ai-ops-title-row">
          <div className="saints-ai-ops-heading">
            <h2 id={`${baseId}-heading`}>Central operacional Saints IA</h2>
            {!minimized && (
              <p>Consulte a agenda, prepare mensagens e revise as alterações antes de confirmar.</p>
            )}
          </div>
          <Button
            type="button"
            variant="secondary"
            className="saints-ai-minimize-btn"
            aria-expanded={!minimized}
            aria-controls={`${baseId}-body`}
            onClick={() => setMinimized(previous => !previous)}
          >
            {minimized ? (
              <>
                <ChevronDown size={15} aria-hidden="true" />
                Abrir
              </>
            ) : (
              <>
                <ChevronUp size={15} aria-hidden="true" />
                Minimizar
              </>
            )}
          </Button>
        </div>
        {!minimized && (
          <div className="saints-ai-context-pills">
            <span className="saints-ai-pill">
              <Bot size={14} aria-hidden="true" />
              {workspaceTitle}
            </span>
            <span className="saints-ai-pill saints-ai-pill--secondary">{segmentPillLabel}</span>
            <span className="saints-ai-pill saints-ai-pill--secondary">Perfil: {rolePillLabel}</span>
            <span className="saints-ai-pill saints-ai-pill--secondary">Tela: {screenLabels[resolvedScreen]}</span>
          </div>
        )}
      </div>

      {!minimized && (
      <div id={`${baseId}-body`} className="saints-ai-ops-body">

      <div
        className="saints-ai-tabs"
        role="tablist"
        aria-label="Modos da Saints IA"
        onKeyDown={handleTabKeyDown}
      >
        {tabs.map(tab => (
          <button
            key={tab.id}
            ref={node => {
              tabRefs.current[tab.id] = node;
            }}
            type="button"
            role="tab"
            id={`${baseId}-tab-${tab.id}`}
            aria-selected={activeTab === tab.id}
            aria-controls={`${baseId}-panel-${tab.id}`}
            tabIndex={activeTab === tab.id ? 0 : -1}
            className="saints-ai-tab"
            onClick={() => {
              setActiveTab(tab.id);
              setError("");
            }}
          >
            {tab.id === "conversation" && <Sparkles size={14} aria-hidden="true" />}
            {tab.id === "whatsapp" && <MessageSquare size={14} aria-hidden="true" />}
            {tab.id === "media" && <ImageIcon size={14} aria-hidden="true" />}
            {tab.id === "audit" && <History size={14} aria-hidden="true" />}
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="saints-ai-alert" role="alert">
          {error}
        </div>
      )}

      <p className="saints-ai-status" role="status" aria-live="polite">
        {statusMessage}
      </p>

      {activeTab === "conversation" && (
        <div
          id={`${baseId}-panel-conversation`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-conversation`}
          className="saints-ai-panel"
        >
          <div className="saints-ai-chips" role="group" aria-label="Atalhos contextuais">
            {quickActions.map(action => (
              <button
                key={action.id}
                type="button"
                className="saints-ai-chip"
                disabled={sending}
                onClick={() => void submitPrompt(action.prompt)}
              >
                <span>{action.label}</span>
                {action.ownerOnly && <small>Dono</small>}
              </button>
            ))}
          </div>

          <form className="saints-ai-form" onSubmit={handlePromptSubmit}>
            <label htmlFor={`${baseId}-prompt`}>
              Pedido para a Saints IA
              <textarea
                id={`${baseId}-prompt`}
                ref={promptRef}
                rows={2}
                value={prompt}
                maxLength={4000}
                disabled={sending}
                placeholder={
                  activeSegment === "estetica_automotiva"
                    ? "Ex.: conferir agenda de hoje, alterar preço do polimento ou preparar WhatsApp…"
                    : "Ex.: listar clientes, ver propostas ou preparar WhatsApp…"
                }
                onChange={event => setPrompt(event.target.value)}
                onKeyDown={event => {
                  if (
                    event.key !== "Enter" ||
                    event.shiftKey ||
                    event.ctrlKey ||
                    event.altKey ||
                    event.metaKey ||
                    event.nativeEvent.isComposing
                  ) {
                    return;
                  }
                  event.preventDefault();
                  if (!sending && prompt.trim()) {
                    void submitPrompt(prompt);
                  }
                }}
              />
            </label>
            <div className="saints-ai-form-row">
              <span className="saints-ai-status">
                Alterações de dados sempre exibem prévia Antes/Depois antes de gravar.
              </span>
              <Button type="submit" disabled={sending || !prompt.trim()}>
                <SendHorizontal size={15} aria-hidden="true" />
                {sending ? "Executando…" : "Executar"}
              </Button>
            </div>
          </form>

          {pendingNotInTurns.map(proposal => (
            <ProposalCard
              key={proposal.id}
              proposal={proposal}
              deciding={decidingId === proposal.id}
              onDecision={(id, decision) => void decideProposal(id, decision)}
              onNavigate={onNavigate}
            />
          ))}

          {turns.length > 0 && (
            <div className="saints-ai-turns" aria-live="polite">
              {turns.map(entry => (
                <article key={entry.id} className="saints-ai-turn">
                  <div className="saints-ai-turn-prompt">
                    <strong>{entry.prompt}</strong>
                    {entry.response.toolLabel && (
                      <span className="saints-ai-pill saints-ai-pill--secondary">
                        {entry.response.toolLabel}
                      </span>
                    )}
                  </div>
                  <div className="saints-ai-turn-answer">
                    <ReactMarkdown
                      skipHtml
                      unwrapDisallowed
                      allowedElements={["p", "em", "strong", "ul", "ol", "li", "blockquote", "pre", "code", "hr", "br"]}
                    >
                      {entry.response.answer}
                    </ReactMarkdown>
                  </div>

                  {entry.response.cards.length > 0 && (
                    <div className="saints-ai-cards">
                      {entry.response.cards.map(card => (
                        <div key={card.id} className="saints-ai-data-card">
                          <div className="saints-ai-data-card-head">
                            <h3>{card.title}</h3>
                            {card.badge && (
                              <span className="saints-ai-pill saints-ai-pill--secondary">{card.badge}</span>
                            )}
                          </div>
                          {card.subtitle && <p>{card.subtitle}</p>}
                          {card.meta && card.meta.length > 0 && (
                            <ul className="saints-ai-meta-list">
                              {card.meta.map((item, idx) => (
                                <li key={`${card.id}-meta-${idx}`}>{item}</li>
                              ))}
                            </ul>
                          )}
                          {(card.href || (card.action && canPrepareWhatsApp)) && (
                            <div className="sa-actions">
                              {card.href && (
                                <Link
                                  prefetch={false}
                                  href={workspacePath(card.href, organizationId)}
                                  className="saints-ai-link"
                                  onClick={onNavigate}
                                >
                                  Abrir detalhes
                                  <ArrowUpRight size={14} aria-hidden="true" />
                                </Link>
                              )}
                              {card.action && canPrepareWhatsApp && (
                                <Button
                                  variant="secondary"
                                  disabled={sending}
                                  aria-label={`Preparar WhatsApp — ${card.title}`}
                                  onClick={() => void runCardAction(card.action!, card.title)}
                                >
                                  <MessageSquare size={14} aria-hidden="true" />
                                  Preparar WhatsApp
                                </Button>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {entry.response.proposal && (
                    <ProposalCard
                      proposal={entry.response.proposal}
                      deciding={decidingId === entry.response.proposal.id}
                      decisionSummary={entry.decisionSummary}
                      affectedHref={entry.affectedHref}
                      onDecision={(id, decision) => void decideProposal(id, decision)}
                      onNavigate={onNavigate}
                    />
                  )}

                  {entry.response.whatsappDraft && (
                    <WhatsAppDraftCard
                      key={entry.response.whatsappDraft.auditId}
                      draft={entry.response.whatsappDraft}
                    />
                  )}

                  {entry.response.navigationLinks.length > 0 && (
                    <div className="sa-actions">
                      {entry.response.navigationLinks.map(item => (
                        <Link
                          key={item.href}
                          prefetch={false}
                          href={workspacePath(item.href, organizationId)}
                          className="saints-ai-link"
                          onClick={onNavigate}
                        >
                          {item.label}
                          <ArrowUpRight size={14} aria-hidden="true" />
                        </Link>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === "whatsapp" && (
        <div
          id={`${baseId}-panel-whatsapp`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-whatsapp`}
          className="saints-ai-panel"
        >
          {!canPrepareWhatsApp ? (
            <p className="saints-ai-status">
              Seu perfil está em modo leitura. Solicite ao dono ou à recepção para preparar rascunhos de WhatsApp.
            </p>
          ) : (
            <form className="saints-ai-form" onSubmit={handlePrepareWhatsApp}>
              <div className="saints-ai-form-grid">
                <label htmlFor={`${baseId}-wa-kind`}>
                  Tipo de mensagem
                  <select
                    id={`${baseId}-wa-kind`}
                    value={waKind}
                    disabled={preparingWa}
                    onChange={event => setWaKind(event.target.value as WhatsappDraftKind)}
                  >
                    {(Object.entries(whatsappKindLabels) as Array<[WhatsappDraftKind, string]>).map(
                      ([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ),
                    )}
                  </select>
                </label>
                <label htmlFor={`${baseId}-wa-query`}>
                  Cliente ou busca (opcional)
                  <input
                    id={`${baseId}-wa-query`}
                    type="text"
                    value={waQuery}
                    maxLength={120}
                    disabled={preparingWa}
                    placeholder="Ex.: nome do cliente ou placa"
                    onChange={event => setWaQuery(event.target.value)}
                  />
                </label>
              </div>
              <label htmlFor={`${baseId}-wa-note`}>
                Observação para incluir na mensagem (opcional)
                <textarea
                  id={`${baseId}-wa-note`}
                  rows={2}
                  value={waNote}
                  maxLength={400}
                  disabled={preparingWa}
                  placeholder="Ex.: confirmar retirada às 17h"
                  onChange={event => setWaNote(event.target.value)}
                />
              </label>
              <div className="saints-ai-form-row">
                <span className="saints-ai-whatsapp-notice">
                  Nenhuma mensagem é enviada automaticamente.
                </span>
                <Button type="submit" disabled={preparingWa}>
                  <MessageSquare size={15} aria-hidden="true" />
                  {preparingWa ? "Preparando…" : "Preparar rascunho"}
                </Button>
              </div>
            </form>
          )}

          {activeDraft ? (
            <WhatsAppDraftCard key={activeDraft.auditId} draft={activeDraft} />
          ) : (
            <p className="saints-ai-status">
              Preencha os dados acima ou peça na aba Conversa e comandos para gerar um rascunho com telefone verificado.
            </p>
          )}
        </div>
      )}

      {activeTab === "media" && (
        <div
          id={`${baseId}-panel-media`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-media`}
          className="saints-ai-panel"
        >
          <div className="saints-ai-context-pills">
            <span className="saints-ai-pill">
              Fotos: {mediaQuota.imagesUsed}/{mediaQuota.imagesLimit} · Vídeos: {mediaQuota.videosUsed}/
              {mediaQuota.videosLimit}
            </span>
            {mediaQuota.providerMode === "simulated" && (
              <span className="saints-ai-pill saints-ai-pill--sim">Demonstração · modo simulado</span>
            )}
          </div>

          {!canGenerateMedia ? (
            <p className="saints-ai-status">
              Seu perfil está em modo leitura e não pode gerar novas fotos ou vídeos.
            </p>
          ) : (
            <form className="saints-ai-form" onSubmit={handleGenerateMedia}>
              <fieldset className="saints-ai-kind-group">
                <legend>Tipo de mídia</legend>
                <button
                  type="button"
                  className="saints-ai-kind-btn"
                  aria-pressed={mediaKind === "image"}
                  disabled={generatingMedia}
                  onClick={() => setMediaKind("image")}
                >
                  <ImageIcon size={15} aria-hidden="true" />
                  Foto
                </button>
                <button
                  type="button"
                  className="saints-ai-kind-btn"
                  aria-pressed={mediaKind === "video"}
                  disabled={generatingMedia}
                  onClick={() => setMediaKind("video")}
                >
                  <Film size={15} aria-hidden="true" />
                  Vídeo
                </button>
              </fieldset>

              <label htmlFor={`${baseId}-media-prompt`}>
                Descrição da foto ou vídeo
                <textarea
                  id={`${baseId}-media-prompt`}
                  rows={3}
                  value={mediaPrompt}
                  maxLength={1200}
                  disabled={generatingMedia}
                  placeholder={
                    activeSegment === "estetica_automotiva"
                      ? "Ex.: carro esportivo preto recém vitrificado em estúdio escuro com luz prateada"
                      : "Ex.: ambiente minimalista escuro com iluminação prateada para campanha institucional"
                  }
                  onChange={event => setMediaPrompt(event.target.value)}
                  required
                />
              </label>

              <div className="saints-ai-form-grid">
                <label htmlFor={`${baseId}-media-aspect`}>
                  Proporção
                  <select
                    id={`${baseId}-media-aspect`}
                    value={mediaAspect}
                    disabled={generatingMedia}
                    onChange={event => setMediaAspect(event.target.value as AiMediaAspectRatio)}
                  >
                    {aiMediaAspectRatios.map(ratio => (
                      <option key={ratio} value={ratio}>
                        {aspectRatioLabels[ratio]}
                      </option>
                    ))}
                  </select>
                </label>
                <label htmlFor={`${baseId}-media-title`}>
                  Título do ativo (opcional)
                  <input
                    id={`${baseId}-media-title`}
                    type="text"
                    value={mediaTitle}
                    maxLength={120}
                    disabled={generatingMedia}
                    placeholder="Ex.: Campanha vitrificação"
                    onChange={event => setMediaTitle(event.target.value)}
                  />
                </label>
              </div>

              <div className="saints-ai-form-row">
                <span className="saints-ai-status">
                  {bootstrap?.providerStatus.mediaNotice ??
                    "Gere prévias para campanhas, redes sociais ou apresentações do workspace."}
                </span>
                <Button type="submit" disabled={generatingMedia || mediaPrompt.trim().length < 4}>
                  <Sparkles size={15} aria-hidden="true" />
                  {generatingMedia ? "Gerando mídia…" : "Gerar mídia"}
                </Button>
              </div>
            </form>
          )}

          {latestMedia && (
            <section
              className="saints-ai-media-result"
              aria-label={`Prévia da mídia gerada: ${latestMedia.title} (${latestMedia.id.slice(0, 8)})`}
            >
              <div className="saints-ai-proposal-head">
                <h3>{latestMedia.title}</h3>
                <div className="saints-ai-context-pills">
                  <span className="saints-ai-pill saints-ai-pill--secondary">
                    {latestMedia.kind === "image" ? "Foto" : "Vídeo"} · {latestMedia.aspect_ratio}
                  </span>
                  {latestMedia.provider_mode === "simulated" && (
                    <span className="saints-ai-pill saints-ai-pill--sim">
                      Demonstração · modo simulado
                    </span>
                  )}
                </div>
              </div>

              <div className="saints-ai-media-frame">
                {latestMedia.kind === "video" && latestMedia.mime_type.startsWith("video/") ? (
                  <video
                    className="saints-ai-media-preview"
                    controls
                    poster={latestMedia.poster_uri ?? undefined}
                    src={latestMedia.data_uri}
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    className="saints-ai-media-preview"
                    src={latestMedia.data_uri}
                    alt={latestMedia.title}
                  />
                )}
              </div>

              {latestMedia.notice && <p className="saints-ai-status">{latestMedia.notice}</p>}

              <div className="sa-actions">
                <a
                  className="button secondary"
                  href={latestMedia.data_uri}
                  download={`${sanitizeFilename(latestMedia.title)}.${fileExtensionForMime(latestMedia.mime_type, latestMedia.kind)}`}
                >
                  <Download size={15} aria-hidden="true" />
                  Baixar
                </a>
                <Button
                  variant="primary"
                  disabled={savingAssetId === latestMedia.id || latestMedia.saved_to_library}
                  onClick={() => void handleSaveAsset(latestMedia)}
                >
                  <Check size={15} aria-hidden="true" />
                  {latestMedia.saved_to_library
                    ? "Salvo nos ativos da organização"
                    : savingAssetId === latestMedia.id
                      ? "Salvando…"
                      : "Salvar nos ativos da organização"}
                </Button>
              </div>
            </section>
          )}

          <div className="saints-ai-panel">
            <h3>Ativos salvos da organização ({savedAssets.length})</h3>
            {savedAssets.length === 0 ? (
              <p className="saints-ai-status">
                Nenhum ativo salvo ainda. Gere uma foto ou vídeo e clique em &ldquo;Salvar nos ativos da organização&rdquo;.
              </p>
            ) : (
              <div className="saints-ai-media-grid">
                {savedAssets.map(asset => (
                  <article key={asset.id} className="saints-ai-asset-card">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={asset.poster_uri ?? asset.data_uri} alt={asset.title} />
                    <strong>{asset.title}</strong>
                    <div className="saints-ai-context-pills">
                      <span className="saints-ai-pill saints-ai-pill--secondary">
                        {asset.kind === "image" ? "Foto" : "Vídeo"} · {asset.aspect_ratio}
                      </span>
                      {asset.provider_mode === "simulated" && (
                        <span className="saints-ai-pill saints-ai-pill--sim">Simulado</span>
                      )}
                    </div>
                    <a
                      className="saints-ai-link"
                      href={asset.data_uri}
                      download={`${sanitizeFilename(asset.title)}.${fileExtensionForMime(asset.mime_type, asset.kind)}`}
                    >
                      <Download size={14} aria-hidden="true" />
                      Baixar
                    </a>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === "audit" && (
        <div
          id={`${baseId}-panel-audit`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-audit`}
          className="saints-ai-panel"
        >
          <div className="saints-ai-form-row">
            <p className="saints-ai-status">
              Execuções recentes neste workspace ({audits.length}).
            </p>
            <Button
              variant="secondary"
              disabled={loadingBootstrap}
              onClick={() => void loadBootstrap()}
            >
              <RefreshCw size={15} aria-hidden="true" />
              {loadingBootstrap ? "Atualizando…" : "Atualizar auditoria"}
            </Button>
          </div>

          {audits.length === 0 ? (
            <p className="saints-ai-status">Nenhuma execução registrada ainda neste workspace.</p>
          ) : (
            <ul className="saints-ai-audit-list" aria-label="Execuções recentes da Saints IA">
              {audits.map(item => (
                <li key={item.id} className="saints-ai-audit-item">
                  <div className="saints-ai-audit-head">
                    <strong>{item.tool_label}</strong>
                    <span className="saints-ai-pill saints-ai-pill--secondary">
                      {aiAuditStatusLabels[item.status]}
                    </span>
                  </div>
                  <p className="saints-ai-status">{item.result_summary || item.summary}</p>
                  <div className="saints-ai-audit-meta">
                    <span>Quem pediu: {aiRoleLabels[item.actor_role]}</span>
                    <span>
                      Horário:{" "}
                      <time dateTime={item.created_at}>{formatDateTime(item.created_at, timeZone)}</time>
                    </span>
                    {item.decided_at && (
                      <span>
                        Decisão:{" "}
                        <time dateTime={item.decided_at}>
                          {formatDateTime(item.decided_at, timeZone)}
                        </time>
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      </div>
      )}
    </section>
  );
}
