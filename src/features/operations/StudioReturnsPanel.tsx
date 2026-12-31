"use client";

import Link from "next/link";
import { useId, useMemo, useState, type FormEvent } from "react";
import { CalendarPlus, Check, ExternalLink, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/controls";
import { workspacePath } from "@/features/workspace/command-catalog";
import {
  buildManualReturnWhatsAppUrl,
  buildSmartReturnWhatsAppDraft,
  classifyReturnDue,
  formatTimePtBr,
  formatYmdPtBr,
  maintenanceReturnStatusLabels,
  type StudioMaintenanceReturn,
  type UpdateReturnResult,
} from "./studio-today-contract";
import "@/styles/studio-today.css";

type ReturnFilter = "open" | "pending" | "contacted" | "completed";

type StudioReturnsPanelProps = {
  organizationId: string;
  today: string;
  timeZone: string;
  canWrite: boolean;
  returns: StudioMaintenanceReturn[];
  onReturnUpdated?: (updated: StudioMaintenanceReturn) => void;
  id?: string;
  headingLevel?: 2 | 3;
};

function sortByDueOn(items: StudioMaintenanceReturn[]): StudioMaintenanceReturn[] {
  return [...items].sort((left, right) => {
    const dueCmp = left.due_on.localeCompare(right.due_on);
    if (dueCmp !== 0) return dueCmp;
    return left.created_at.localeCompare(right.created_at);
  });
}

export function StudioReturnsPanel({
  organizationId,
  today,
  timeZone,
  canWrite,
  returns: propReturns,
  onReturnUpdated,
  id,
  headingLevel = 2,
}: StudioReturnsPanelProps) {
  const [localOverrides, setLocalOverrides] = useState<Record<string, StudioMaintenanceReturn>>({});
  const [filter, setFilter] = useState<ReturnFilter>("open");
  const [whatsAppId, setWhatsAppId] = useState<string | null>(null);
  const [draftMessage, setDraftMessage] = useState("");
  const [completeId, setCompleteId] = useState<string | null>(null);
  const [generatedReservation, setGeneratedReservation] = useState<"yes" | "no">("no");
  const [completeNotes, setCompleteNotes] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const headingId = useId();
  const messageFieldId = useId();
  const notesFieldId = useId();

  const items = useMemo(() => {
    const merged = propReturns.map(item => localOverrides[item.id] ?? item);
    return sortByDueOn(merged);
  }, [propReturns, localOverrides]);

  const counts = useMemo(() => {
    let pending = 0;
    let contacted = 0;
    let completed = 0;
    for (const item of items) {
      if (item.status === "pending") pending += 1;
      else if (item.status === "contacted") contacted += 1;
      else if (item.status === "completed") completed += 1;
    }
    return { pending, contacted, completed, open: pending + contacted };
  }, [items]);

  const visibleItems = useMemo(() => {
    if (filter === "open") return items.filter(item => item.status !== "completed");
    return items.filter(item => item.status === filter);
  }, [items, filter]);

  function applyUpdate(updated: StudioMaintenanceReturn) {
    if (onReturnUpdated) {
      onReturnUpdated(updated);
    } else {
      setLocalOverrides(previous => ({ ...previous, [updated.id]: updated }));
    }
  }

  function createSmartDraft(item: StudioMaintenanceReturn) {
    return buildSmartReturnWhatsAppDraft({
      clientName: item.contact_name,
      vehicleBrand: item.vehicle_brand,
      vehicleModel: item.vehicle_model,
      plate: item.vehicle_plate,
      lastServiceName: item.service_name,
      lastServiceAt: item.last_service_at ?? null,
      dueOn: item.due_on,
      timeZone,
    });
  }

  function openWhatsAppComposer(item: StudioMaintenanceReturn) {
    setErrorMessage("");
    setStatusMessage("");
    setCompleteId(null);
    if (whatsAppId === item.id) {
      setWhatsAppId(null);
      return;
    }
    setDraftMessage(createSmartDraft(item));
    setWhatsAppId(item.id);
  }

  function openCompleteBox(item: StudioMaintenanceReturn) {
    setErrorMessage("");
    setStatusMessage("");
    setWhatsAppId(null);
    if (completeId === item.id) {
      setCompleteId(null);
      return;
    }
    setGeneratedReservation("no");
    setCompleteNotes(item.notes || "");
    setCompleteId(item.id);
  }

  async function patchReturn(
    item: StudioMaintenanceReturn,
    body:
      | { action: "mark_contacted"; expected_revision: number; notes?: string }
      | {
          action: "complete";
          expected_revision: number;
          generated_reservation: boolean;
          notes?: string;
        },
  ) {
    setBusyId(item.id);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const response = await fetch(
        `/api/v1/organizations/${organizationId}/returns/${item.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify(body),
        },
      );
      const payload = (await response.json().catch(() => ({}))) as {
        data?: UpdateReturnResult;
        error?: { message?: string };
      };
      if (!response.ok || !payload.data) {
        setErrorMessage(
          payload.error?.message ??
            (response.status === 409
              ? "Este retorno foi atualizado recentemente. Recarregue a página para continuar."
              : "Não foi possível atualizar o retorno manual."),
        );
        return null;
      }
      applyUpdate(payload.data.maintenance_return);
      return payload.data.maintenance_return;
    } catch {
      setErrorMessage("Não foi possível atualizar o retorno manual. Verifique sua conexão.");
      return null;
    } finally {
      setBusyId(null);
    }
  }

  async function handleMarkContacted(item: StudioMaintenanceReturn) {
    if (!canWrite || item.status === "completed") return;
    if (item.status === "contacted") {
      setStatusMessage("WhatsApp aberto para novo contato com o cliente.");
      return;
    }
    const updated = await patchReturn(item, {
      action: "mark_contacted",
      expected_revision: item.revision,
    });
    if (updated) {
      setStatusMessage("Contato no WhatsApp registrado na lista de retorno.");
    }
  }

  async function handleCompleteSubmit(
    event: FormEvent<HTMLFormElement>,
    item: StudioMaintenanceReturn,
  ) {
    event.preventDefault();
    if (!canWrite || busyId === item.id) return;
    const generated = generatedReservation === "yes";
    const updated = await patchReturn(item, {
      action: "complete",
      expected_revision: item.revision,
      generated_reservation: generated,
      ...(completeNotes.trim() ? { notes: completeNotes.trim() } : {}),
    });
    if (updated) {
      setCompleteId(null);
      setCompleteNotes("");
      setStatusMessage(
        generated
          ? "Retorno concluído com indicação de nova reserva."
          : "Retorno concluído sem nova reserva.",
      );
    }
  }

  const HeadingTag = headingLevel === 3 ? "h3" : "h2";

  return (
    <section id={id} className="returns-panel" aria-labelledby={headingId}>
      <div className="returns-panel-header">
        <div className="returns-panel-kicker-row">
          <span className="returns-panel-kicker">Manutenção</span>
          <span className="returns-manual-pill">Manual</span>
        </div>
        <HeadingTag id={headingId}>Lembretes</HeadingTag>
        <p className="returns-panel-subtitle">
          Próximas manutenções registradas ao entregar cada veículo.
        </p>
      </div>

      <div className="returns-filter-bar" role="group" aria-label="Filtrar retornos por status">
        <button
          type="button"
          aria-pressed={filter === "open"}
          onClick={() => setFilter("open")}
        >
          Abertos ({counts.open})
        </button>
        <button
          type="button"
          aria-pressed={filter === "pending"}
          onClick={() => setFilter("pending")}
        >
          Pendentes ({counts.pending})
        </button>
        <button
          type="button"
          aria-pressed={filter === "contacted"}
          onClick={() => setFilter("contacted")}
        >
          Contatados ({counts.contacted})
        </button>
        <button
          type="button"
          aria-pressed={filter === "completed"}
          onClick={() => setFilter("completed")}
        >
          Concluídos ({counts.completed})
        </button>
      </div>

      {errorMessage && (
        <p role="alert" className="today-banner">
          {errorMessage}
        </p>
      )}
      {statusMessage && (
        <p role="status" className="today-banner">
          {statusMessage}
        </p>
      )}

      {visibleItems.length === 0 ? (
        <p className="returns-empty">
          {filter === "completed"
            ? "Nenhum retorno concluído ainda."
            : filter === "contacted"
              ? "Nenhum cliente contatado aguardando conclusão."
              : "Nenhum retorno pendente. Ao concluir uma entrega com próxima manutenção, o lembrete aparece aqui."}
        </p>
      ) : (
        <ul className="returns-list">
          {visibleItems.map((item, index) => {
            const vehicleLabel = `${item.vehicle_brand} ${item.vehicle_model}`.trim();
            const dueInfo = classifyReturnDue(item.due_on, today);
            const dueBadgeText =
              dueInfo.bucket === "future" ? formatYmdPtBr(item.due_on) : dueInfo.label;
            const isComposerOpen = whatsAppId === item.id;
            const isCompleteOpen = completeId === item.id;
            const isBusy = busyId === item.id;
            const waUrl = isComposerOpen
              ? buildManualReturnWhatsAppUrl(item.contact_phone, draftMessage)
              : null;
            const highlightPrimary =
              index === 0 &&
              item.status === "pending" &&
              (dueInfo.bucket === "overdue" ||
                dueInfo.bucket === "today" ||
                dueInfo.bucket === "upcoming" ||
                filter === "open" ||
                filter === "pending");

            return (
              <li key={item.id} className="returns-item">
                <div className="returns-item-top">
                  <div>
                    <p className="returns-item-vehicle">
                      {vehicleLabel} · <span className="today-plate">{item.vehicle_plate}</span>
                    </p>
                    <p className="returns-item-meta">
                      {item.contact_name} · {item.service_name}
                    </p>
                    <p className="returns-item-meta">
                      WhatsApp: {item.contact_phone || "não informado"}
                    </p>
                  </div>
                  <span className="today-status-pill" data-tone={dueInfo.bucket}>
                    {dueBadgeText}
                  </span>
                </div>

                <div className="returns-item-badges">
                  <span
                    className="today-status-pill"
                    data-tone={
                      item.status === "completed"
                        ? "delivered"
                        : item.status === "contacted"
                          ? "arrived"
                          : "confirmed"
                    }
                  >
                    <span className="today-status-dot" aria-hidden="true" />
                    {maintenanceReturnStatusLabels[item.status]}
                  </span>
                  {item.contacted_at && (
                    <span className="returns-item-meta">
                      Contatado às{" "}
                      <time dateTime={item.contacted_at}>
                        {formatTimePtBr(item.contacted_at, timeZone)}
                      </time>
                    </span>
                  )}
                  {item.status === "completed" && (
                    <span
                      className="today-status-pill"
                      data-tone={item.generated_reservation ? "ready" : "free"}
                    >
                      {item.generated_reservation ? "Gerou nova reserva" : "Sem nova reserva"}
                    </span>
                  )}
                </div>

                {item.notes && <p className="returns-item-meta">Obs.: {item.notes}</p>}

                {canWrite && item.status !== "completed" && (
                  <div className="returns-item-actions">
                    <Button
                      variant={highlightPrimary ? "primary" : "secondary"}
                      className="returns-whatsapp-btn"
                      aria-expanded={isComposerOpen}
                      disabled={isBusy}
                      onClick={() => openWhatsAppComposer(item)}
                    >
                      <MessageCircle size={15} aria-hidden="true" />
                      Contatar no WhatsApp
                    </Button>
                    <Button
                      variant="secondary"
                      aria-expanded={isCompleteOpen}
                      disabled={isBusy}
                      onClick={() => openCompleteBox(item)}
                    >
                      <Check size={15} aria-hidden="true" />
                      Concluir
                    </Button>
                  </div>
                )}

                {canWrite && isComposerOpen && (
                  <div className="returns-composer">
                    <label htmlFor={`${messageFieldId}-${item.id}`}>
                      Mensagem para o WhatsApp
                      <textarea
                        id={`${messageFieldId}-${item.id}`}
                        value={draftMessage}
                        onChange={event => setDraftMessage(event.target.value)}
                        rows={4}
                      />
                    </label>
                    <p className="returns-composer-note">
                      Envio manual: nenhuma mensagem é disparada automaticamente. Revise o texto e
                      abra o WhatsApp para enviar.
                    </p>
                    <div className="sa-actions">
                      {waUrl ? (
                        <a
                          className="button primary"
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => void handleMarkContacted(item)}
                        >
                          <ExternalLink size={15} aria-hidden="true" />
                          Abrir WhatsApp
                        </a>
                      ) : (
                        <>
                          <p className="returns-composer-note" role="status">
                            Cadastre um WhatsApp válido no perfil do cliente para abrir o link.
                          </p>
                          <Button
                            variant="primary"
                            disabled={isBusy}
                            onClick={() => void handleMarkContacted(item)}
                          >
                            Marcar como contatado
                          </Button>
                        </>
                      )}
                      <Button
                        variant="secondary"
                        onClick={() => setDraftMessage(createSmartDraft(item))}
                      >
                        Restaurar rascunho
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => setWhatsAppId(null)}
                      >
                        Fechar
                      </Button>
                    </div>
                  </div>
                )}

                {canWrite && isCompleteOpen && (
                  <form
                    className="returns-complete-box"
                    onSubmit={event => void handleCompleteSubmit(event, item)}
                  >
                    <fieldset className="returns-complete-fieldset">
                      <legend>Este contato gerou uma nova reserva?</legend>
                      <div className="returns-radio-group">
                        <label className="returns-radio-option">
                          <input
                            type="radio"
                            name={`generated-reservation-${item.id}`}
                            value="yes"
                            checked={generatedReservation === "yes"}
                            onChange={() => setGeneratedReservation("yes")}
                          />
                          <span>Sim</span>
                        </label>
                        <label className="returns-radio-option">
                          <input
                            type="radio"
                            name={`generated-reservation-${item.id}`}
                            value="no"
                            checked={generatedReservation === "no"}
                            onChange={() => setGeneratedReservation("no")}
                          />
                          <span>Não</span>
                        </label>
                      </div>
                    </fieldset>

                    {generatedReservation === "yes" && (
                      <div className="sa-actions">
                        <Link
                          prefetch={false}
                          className="button secondary"
                          href={workspacePath("/app/agenda?novo=1", organizationId)}
                        >
                          <CalendarPlus size={15} aria-hidden="true" />
                          Abrir agenda para reservar
                        </Link>
                      </div>
                    )}

                    <label htmlFor={`${notesFieldId}-${item.id}`}>
                      Observações (opcional)
                      <textarea
                        id={`${notesFieldId}-${item.id}`}
                        value={completeNotes}
                        onChange={event => setCompleteNotes(event.target.value)}
                        maxLength={800}
                        rows={2}
                        placeholder="Ex.: Cliente agendou manutenção de vitrificação para sexta-feira."
                      />
                    </label>

                    <div className="sa-actions">
                      <Button type="submit" variant="primary" disabled={isBusy}>
                        {isBusy ? "Salvando…" : "Confirmar conclusão"}
                      </Button>
                      <Button
                        variant="secondary"
                        disabled={isBusy}
                        onClick={() => setCompleteId(null)}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
