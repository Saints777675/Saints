"use client";

import Link from "next/link";
import { useId, useMemo, useRef, useState } from "react";
import { Calendar, CheckCircle2, Circle, CircleDot, FileText } from "lucide-react";
import { Button } from "@/components/ui/controls";
import { workspacePath } from "@/features/workspace/command-catalog";
import { studioQuoteUrl } from "@/features/commercial/studio-quote-contract";
import {
  attendanceNextActionLabels,
  attendanceNextStage,
  attendanceStageLabels,
  attendanceStageShortLabels,
  attendanceStages,
  formatTimePtBr,
  formatYmdPtBr,
  type AdvanceAttendanceResult,
  type AttendanceStage,
  type StartAttendanceResult,
  type StudioMaintenanceReturn,
  type StudioServiceAttendance,
  type StudioTodayBox,
  type StudioTodayEntry,
  type StudioTodaySnapshot,
  type StudioTodaySummary,
} from "./studio-today-contract";
import { StudioAttendanceChecklist } from "./StudioAttendanceChecklist";
import { StudioDeliveryBar } from "./StudioDeliveryBar";
import { StudioReturnsPanel } from "./StudioReturnsPanel";
import "@/styles/studio-today.css";

type StudioTodayWorkspaceProps = {
  initialSnapshot: StudioTodaySnapshot;
};

function formatDateOverlinePtBr(dateYmd: string): string {
  const parsed = new Date(`${dateYmd}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return `Operação diária · ${dateYmd}`;
  const formatted = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(parsed);
  const capitalized = formatted.charAt(0).toUpperCase() + formatted.slice(1);
  return `Operação diária · ${capitalized}`;
}

function recomputeSummary(
  boxes: StudioTodayBox[],
  returns: StudioMaintenanceReturn[],
  previousPendingConfirmation: number,
): StudioTodaySummary {
  let vehiclesInBoxes = 0;
  let awaitingArrival = 0;
  let arrived = 0;
  let inProgress = 0;
  let readyForDelivery = 0;
  let delivered = 0;

  for (const box of boxes) {
    for (const entry of box.entries) {
      if (!entry.attendance) {
        vehiclesInBoxes += 1;
        awaitingArrival += 1;
        continue;
      }
      const stage = entry.attendance.stage;
      if (stage === "delivered") {
        delivered += 1;
      } else {
        vehiclesInBoxes += 1;
        if (stage === "arrived") arrived += 1;
        else if (stage === "in_progress") inProgress += 1;
        else if (stage === "ready") readyForDelivery += 1;
      }
    }
  }

  const pendingReturns = returns.filter(item => item.status !== "completed").length;

  return {
    vehiclesInBoxes,
    awaitingArrival,
    arrived,
    inProgress,
    readyForDelivery,
    delivered,
    pendingReturns,
    pendingConfirmation: previousPendingConfirmation,
  };
}

function entryStatusMeta(entry: StudioTodayEntry): { label: string; tone: string } {
  if (!entry.attendance) {
    return { label: "Confirmado (aguardando chegada)", tone: "confirmed" };
  }
  return {
    label: attendanceStageLabels[entry.attendance.stage],
    tone: entry.attendance.stage,
  };
}

function boxHeaderStatus(box: StudioTodayBox): { label: string; tone: string } {
  if (box.entries.length === 0) {
    return { label: "Box livre", tone: "free" };
  }
  const priority = (entry: StudioTodayEntry): number => {
    if (!entry.attendance) return 3;
    switch (entry.attendance.stage) {
      case "ready":
        return 0;
      case "in_progress":
        return 1;
      case "arrived":
        return 2;
      case "delivered":
        return 4;
    }
  };
  const featured = [...box.entries].sort((a, b) => priority(a) - priority(b))[0];
  return entryStatusMeta(featured);
}

function stageTimestamp(attendance: StudioServiceAttendance | null, stage: AttendanceStage): string | null {
  if (!attendance) return null;
  switch (stage) {
    case "arrived":
      return attendance.arrived_at;
    case "in_progress":
      return attendance.started_at;
    case "ready":
      return attendance.ready_at;
    case "delivered":
      return attendance.delivered_at;
  }
}

function stepState(
  attendance: StudioServiceAttendance | null,
  stage: AttendanceStage,
): "done" | "current" | "pending" {
  if (!attendance) return "pending";
  const currentIdx = attendanceStages.indexOf(attendance.stage);
  const stepIdx = attendanceStages.indexOf(stage);
  if (attendance.stage === "delivered") return "done";
  if (stepIdx < currentIdx) return "done";
  if (stepIdx === currentIdx) return "current";
  return "pending";
}

export function StudioTodayWorkspace({ initialSnapshot }: StudioTodayWorkspaceProps) {
  const [snapshot, setSnapshot] = useState<StudioTodaySnapshot>(initialSnapshot);
  const [selectedDeliveryId, setSelectedDeliveryId] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const boxesHeadingId = useId();
  const deliveryBarRef = useRef<HTMLElement | null>(null);

  const readyEntries = useMemo(() => {
    const items: StudioTodayEntry[] = [];
    for (const box of snapshot.boxes) {
      for (const entry of box.entries) {
        if (entry.attendance?.stage === "ready") {
          items.push(entry);
        }
      }
    }
    return items;
  }, [snapshot.boxes]);

  function updateEntryAttendance(
    reservationId: string,
    attendance: StudioServiceAttendance,
    newReturn?: StudioMaintenanceReturn | null,
  ) {
    setSnapshot(previous => {
      const nextBoxes = previous.boxes.map(box => ({
        ...box,
        entries: box.entries.map(entry =>
          entry.reservation_id === reservationId
            ? {
                ...entry,
                reservation_status:
                  attendance.stage === "delivered" ? ("completed" as const) : entry.reservation_status,
                attendance,
              }
            : entry,
        ),
      }));

      let nextReturns = previous.returns;
      if (newReturn) {
        const filtered = previous.returns.filter(item => item.id !== newReturn.id);
        nextReturns = [...filtered, newReturn].sort((a, b) => a.due_on.localeCompare(b.due_on));
      }

      return {
        ...previous,
        boxes: nextBoxes,
        returns: nextReturns,
        summary: recomputeSummary(nextBoxes, nextReturns, previous.summary.pendingConfirmation),
      };
    });
  }

  function handleReturnUpdated(updated: StudioMaintenanceReturn) {
    setSnapshot(previous => {
      const nextReturns = previous.returns.map(item => (item.id === updated.id ? updated : item));
      return {
        ...previous,
        returns: nextReturns,
        summary: recomputeSummary(previous.boxes, nextReturns, previous.summary.pendingConfirmation),
      };
    });
  }

  function handleAttendanceUpdate(updated: StudioServiceAttendance) {
    updateEntryAttendance(updated.reservation_id, updated);
  }

  async function handleStartAttendance(entry: StudioTodayEntry) {
    if (!snapshot.canWrite || busyKey) return;
    setBusyKey(entry.reservation_id);
    setErrorMessage("");
    setStatusMessage("");

    try {
      const response = await fetch(`/api/v1/organizations/${snapshot.organizationId}/today`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ reservation_id: entry.reservation_id }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        data?: StartAttendanceResult;
        error?: { message?: string };
      };
      if (!response.ok || !payload.data) {
        setErrorMessage(
          payload.error?.message ?? "Não foi possível registrar a chegada do veículo.",
        );
        return;
      }
      updateEntryAttendance(entry.reservation_id, payload.data.attendance);
      setStatusMessage(
        `Chegada registrada para ${entry.vehicle_brand} ${entry.vehicle_model} (${entry.vehicle_plate}).`,
      );
    } catch {
      setErrorMessage("Não foi possível registrar a chegada. Verifique sua conexão.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleAdvanceStage(entry: StudioTodayEntry) {
    const attendance = entry.attendance;
    if (!snapshot.canWrite || !attendance || busyKey) return;
    const nextStage = attendanceNextStage[attendance.stage];
    if (!nextStage || nextStage === "delivered") return;

    setBusyKey(attendance.id);
    setErrorMessage("");
    setStatusMessage("");

    try {
      const response = await fetch(
        `/api/v1/organizations/${snapshot.organizationId}/today/${attendance.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({
            expected_revision: attendance.revision,
            next_stage: nextStage,
          }),
        },
      );
      const payload = (await response.json().catch(() => ({}))) as {
        data?: AdvanceAttendanceResult;
        error?: { message?: string };
      };
      if (!response.ok || !payload.data) {
        setErrorMessage(
          payload.error?.message ??
            (response.status === 409
              ? "Este atendimento foi alterado. Atualize a tela para continuar."
              : "Não foi possível atualizar a etapa do atendimento."),
        );
        return;
      }
      updateEntryAttendance(entry.reservation_id, payload.data.attendance);
      if (nextStage === "ready") {
        setSelectedDeliveryId(payload.data.attendance.id);
      }
      setStatusMessage(
        `${entry.vehicle_brand} ${entry.vehicle_model} atualizado para ${attendanceStageLabels[nextStage]}.`,
      );
    } catch {
      setErrorMessage("Não foi possível atualizar a etapa. Verifique sua conexão.");
    } finally {
      setBusyKey(null);
    }
  }

  function handleFocusDelivery(attendanceId: string) {
    setSelectedDeliveryId(attendanceId);
    setErrorMessage("");
    requestAnimationFrame(() => {
      const target = deliveryBarRef.current;
      if (!target) return;
      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ behavior: prefersReduced ? "auto" : "smooth", block: "nearest" });
      target.focus();
    });
  }

  function handleDelivered(result: AdvanceAttendanceResult, entry: StudioTodayEntry) {
    updateEntryAttendance(entry.reservation_id, result.attendance, result.maintenance_return);
    setSelectedDeliveryId(null);
    setErrorMessage("");
    const vehicleLabel = `${entry.vehicle_brand} ${entry.vehicle_model}`.trim();
    if (result.maintenance_return) {
      setStatusMessage(
        `Entrega registrada para ${vehicleLabel}. Retorno manual salvo para ${formatYmdPtBr(result.maintenance_return.due_on)}.`,
      );
    } else {
      setStatusMessage(
        `Entrega registrada para ${vehicleLabel} sem próxima manutenção programada.`,
      );
    }
  }

  const agendaHref = workspacePath("/app/agenda", snapshot.organizationId);
  const newQuoteHref = studioQuoteUrl(snapshot.organizationId, { create: true });

  return (
    <div className="today-page">
      <header className="today-header">
        <div className="today-heading">
          <p className="today-overline">{formatDateOverlinePtBr(snapshot.date)}</p>
          <h1>Hoje</h1>
          <p className="today-subtitle">
            Acompanhe os veículos por box e o andamento de cada serviço, da chegada à entrega.
          </p>
        </div>

        <div className="today-header-actions">
          <Link prefetch={false} className="button secondary" href={agendaHref}>
            <Calendar size={15} aria-hidden="true" />
            Agenda
          </Link>
          {snapshot.canWrite && (
            <Link prefetch={false} className="button primary" href={newQuoteHref}>
              <FileText size={15} aria-hidden="true" />
              Novo orçamento
            </Link>
          )}
        </div>
      </header>

      {!snapshot.canWrite && (
        <p role="status" className="today-banner">
          Acesso somente para consulta. Acompanhe o andamento dos boxes e a lista de retorno manual.
        </p>
      )}

      <section aria-label="Resumo operacional de hoje">
        <div className="today-kpi-grid">
          <div className="today-kpi-card">
            <span className="today-kpi-label">Veículos nos boxes</span>
            <strong className="today-kpi-value">{snapshot.summary.vehiclesInBoxes}</strong>
          </div>
          <div className="today-kpi-card">
            <span className="today-kpi-label">Em execução</span>
            <strong className="today-kpi-value">{snapshot.summary.inProgress}</strong>
          </div>
          <div className="today-kpi-card">
            <span className="today-kpi-label">Prontos para entrega</span>
            <strong className="today-kpi-value">{snapshot.summary.readyForDelivery}</strong>
          </div>
          <a href="#lista-retorno-manual" className="today-kpi-card">
            <span className="today-kpi-label">Retornos pendentes</span>
            <strong className="today-kpi-value">{snapshot.summary.pendingReturns}</strong>
          </a>
        </div>
      </section>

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

      <section className="today-boxes-section" aria-labelledby={boxesHeadingId}>
        <div className="today-section-heading">
          <h2 id={boxesHeadingId}>Veículos por box</h2>
          {snapshot.summary.delivered > 0 && (
            <span className="today-section-meta">
              {snapshot.summary.delivered === 1
                ? "1 veículo entregue hoje"
                : `${snapshot.summary.delivered} veículos entregues hoje`}
            </span>
          )}
        </div>

        {snapshot.boxes.length === 0 ? (
          <section className="sa-card">
            <p>Nenhum box ativo configurado neste estúdio.</p>
            <div className="sa-actions">
              <Link
                prefetch={false}
                className="button secondary"
                href={workspacePath("/app/settings", snapshot.organizationId)}
              >
                Configurar boxes
              </Link>
            </div>
          </section>
        ) : (
          <div className="today-boxes-grid">
            {snapshot.boxes.map(box => {
              const headerStatus = boxHeaderStatus(box);
              const hasSelectedDelivery = box.entries.some(
                entry => entry.attendance?.id && entry.attendance.id === selectedDeliveryId,
              );

              return (
                <article
                  key={box.id}
                  className="today-box-card"
                  data-selected={hasSelectedDelivery ? "true" : undefined}
                >
                  <div className="today-box-header">
                    <div className="today-box-title-group">
                      <h3 className="today-box-title">{box.name}</h3>
                      {box.description && <p className="today-box-desc">{box.description}</p>}
                    </div>
                    <span className="today-status-pill" data-tone={headerStatus.tone}>
                      <span className="today-status-dot" aria-hidden="true" />
                      {headerStatus.label}
                    </span>
                  </div>

                  <div className="today-box-body">
                    {box.entries.length === 0 ? (
                      <div className="today-box-empty">
                        <p>Nenhum veículo confirmado neste box para hoje.</p>
                        <div className="sa-actions">
                          <Link prefetch={false} className="button secondary" href={agendaHref}>
                            Ver agenda
                          </Link>
                        </div>
                      </div>
                    ) : (
                      <div className="today-entry-list">
                        {box.entries.map(entry => {
                          const vehicleLabel =
                            `${entry.vehicle_brand} ${entry.vehicle_model}`.trim();
                          const att = entry.attendance;
                          const statusMeta = entryStatusMeta(entry);
                          const startTime = formatTimePtBr(entry.starts_at, snapshot.timeZone);
                          const endTime = formatTimePtBr(entry.ends_at, snapshot.timeZone);
                          const isBusy =
                            busyKey === entry.reservation_id ||
                            (att !== null && busyKey === att.id);

                          return (
                            <div key={entry.reservation_id} className="today-entry">
                              <div className="today-entry-top">
                                <p className="today-vehicle-title">
                                  {vehicleLabel} ·{" "}
                                  <span className="today-plate">{entry.vehicle_plate}</span>
                                </p>
                                {startTime && endTime && (
                                  <span className="today-time-window">
                                    {startTime}–{endTime}
                                  </span>
                                )}
                              </div>

                              {box.entries.length > 1 && (
                                <div>
                                  <span className="today-status-pill" data-tone={statusMeta.tone}>
                                    <span className="today-status-dot" aria-hidden="true" />
                                    {statusMeta.label}
                                  </span>
                                </div>
                              )}

                              <div className="today-entry-details">
                                <p>
                                  Cliente: <strong>{entry.contact_name}</strong>
                                </p>
                                <p>
                                  Serviço: <strong>{entry.service_name}</strong>
                                </p>
                                {entry.service_description && (
                                  <p className="today-service-description">
                                    {entry.service_description}
                                  </p>
                                )}
                              </div>

                              <ol
                                className="today-stepper"
                                aria-label={`Etapas do atendimento de ${vehicleLabel}`}
                              >
                                {attendanceStages.map(stage => {
                                  const state = stepState(att, stage);
                                  const ts = stageTimestamp(att, stage);
                                  const formattedTime = ts
                                    ? formatTimePtBr(ts, snapshot.timeZone)
                                    : "";

                                  return (
                                    <li key={stage} className="today-step" data-state={state}>
                                      <span className="today-step-head">
                                        {state === "done" ? (
                                          <CheckCircle2 size={12} aria-hidden="true" />
                                        ) : state === "current" ? (
                                          <CircleDot size={12} aria-hidden="true" />
                                        ) : (
                                          <Circle size={12} aria-hidden="true" />
                                        )}
                                        <span>{attendanceStageShortLabels[stage]}</span>
                                      </span>
                                      {ts && formattedTime && (
                                        <time className="today-step-time" dateTime={ts}>
                                          {formattedTime}
                                        </time>
                                      )}
                                    </li>
                                  );
                                })}
                              </ol>

                              {att?.stage === "delivered" && (
                                <p className="today-delivery-summary">
                                  {att.next_maintenance_on
                                    ? `Próxima manutenção: ${formatYmdPtBr(att.next_maintenance_on)}`
                                    : `Sem próxima manutenção: ${att.skip_maintenance_reason}`}
                                </p>
                              )}

                              {att ? (
                                <StudioAttendanceChecklist
                                  organizationId={snapshot.organizationId}
                                  attendance={att}
                                  canWrite={snapshot.canWrite}
                                  onAttendanceChange={handleAttendanceUpdate}
                                />
                              ) : (
                                <p className="today-checklist-hint">
                                  Registre a chegada para liberar o checklist fotográfico.
                                </p>
                              )}

                              {snapshot.canWrite && (
                                <div className="today-entry-actions">
                                  {!att ? (
                                    <Button
                                      variant="secondary"
                                      disabled={isBusy}
                                      onClick={() => void handleStartAttendance(entry)}
                                    >
                                      {isBusy ? "Registrando chegada…" : "Registrar chegada"}
                                    </Button>
                                  ) : att.stage === "ready" ? (
                                    <Button
                                      variant="primary"
                                      onClick={() => handleFocusDelivery(att.id)}
                                    >
                                      {attendanceNextActionLabels.ready}
                                    </Button>
                                  ) : att.stage !== "delivered" ? (
                                    <Button
                                      variant="secondary"
                                      disabled={isBusy}
                                      onClick={() => void handleAdvanceStage(entry)}
                                    >
                                      {isBusy
                                        ? "Atualizando etapa…"
                                        : attendanceNextActionLabels[att.stage]}
                                    </Button>
                                  ) : null}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <StudioDeliveryBar
        organizationId={snapshot.organizationId}
        readyEntries={readyEntries}
        selectedAttendanceId={selectedDeliveryId}
        onSelectAttendance={setSelectedDeliveryId}
        todayDate={snapshot.date}
        canWrite={snapshot.canWrite}
        onDelivered={handleDelivered}
        barRef={deliveryBarRef}
      />

      <StudioReturnsPanel
        id="lista-retorno-manual"
        organizationId={snapshot.organizationId}
        today={snapshot.date}
        timeZone={snapshot.timeZone}
        canWrite={snapshot.canWrite}
        returns={snapshot.returns}
        onReturnUpdated={handleReturnUpdated}
      />
    </div>
  );
}
