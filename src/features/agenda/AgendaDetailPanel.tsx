"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { CalendarClock, CheckCircle2, Clock, Edit3, Shield, XCircle } from "lucide-react";
import { Button } from "@/components/ui/controls";
import { addCalendarDays } from "@/features/crm/follow-ups";
import {
  DEFAULT_AGENDA_END_HOUR,
  DEFAULT_AGENDA_START_HOUR,
  formatSlotTimeRange,
  isActiveSlotStatus,
  reservationEventLabels,
  type AgendaReservation,
  type AgendaResource,
  type TransitionReservationInput,
} from "./agenda-contract";

export type AgendaVisualTone = "confirmed" | "pending_confirmation" | "in_progress" | "no_show" | "cancelled" | "block";

export function getReservationTone(reservation: Pick<AgendaReservation, "kind" | "status">): AgendaVisualTone {
  if (reservation.kind === "block" || reservation.status === "blocked") return "block";
  if (reservation.status === "confirmed" || reservation.status === "completed") return "confirmed";
  if (reservation.status === "in_progress") return "in_progress";
  if (reservation.status === "pending_confirmation") return "pending_confirmation";
  if (reservation.status === "no_show") return "no_show";
  return "cancelled";
}

export function getReservationStatusText(reservation: Pick<AgendaReservation, "kind" | "status">): string {
  if (reservation.kind === "block" || reservation.status === "blocked") return "Bloqueio";
  switch (reservation.status) {
    case "confirmed":
      return "Confirmado";
    case "in_progress":
      return "Em andamento";
    case "pending_confirmation":
      return "Aguardando recepção";
    case "no_show":
      return "Falta";
    case "cancelled":
      return "Cancelado";
    case "rescheduled":
      return "Remarcado";
    case "completed":
      return "Concluído";
    default:
      return "Confirmado";
  }
}

export function getQuoteStatusText(status: string | null): string {
  switch (status) {
    case "approved":
      return "Aprovado";
    case "sent":
      return "Enviado";
    case "draft":
      return "Rascunho";
    case "declined":
      return "Recusado";
    case "expired":
      return "Expirado";
    default:
      return "Sem orçamento vinculado";
  }
}

export function getDatePartsInTimeZone(iso: string, timeZone: string): {
  date: string;
  hour: number;
  minute: number;
  totalMinutes: number;
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const map = Object.fromEntries(parts.map(part => [part.type, part.value]));
  const hour = Number(map.hour ?? 0) % 24;
  const minute = Number(map.minute ?? 0);
  return {
    date: `${map.year}-${map.month}-${map.day}`,
    hour,
    minute,
    totalMinutes: hour * 60 + minute,
  };
}

export function buildIsoInTimeZone(dateStr: string, timeStr: string, timeZone: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const [hh, mm] = timeStr.split(":").map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return "";
  const safeH = Number.isFinite(hh) ? hh : 8;
  const safeM = Number.isFinite(mm) ? mm : 0;

  let utc = Date.UTC(y, m - 1, d, safeH, safeM, 0);
  for (let pass = 0; pass < 2; pass++) {
    const parts = getDatePartsInTimeZone(new Date(utc).toISOString(), timeZone);
    const [py, pm, pd] = parts.date.split("-").map(Number);
    const wallAsUtc = Date.UTC(py, pm - 1, pd, parts.hour, parts.minute, 0);
    const targetAsUtc = Date.UTC(y, m - 1, d, safeH, safeM, 0);
    const diff = wallAsUtc - targetAsUtc;
    if (diff === 0) break;
    utc -= diff;
  }
  return new Date(utc).toISOString();
}

export function diffCalendarDays(startDate: string, endDate: string): number {
  const startMs = Date.parse(`${startDate}T12:00:00Z`);
  const endMs = Date.parse(`${endDate}T12:00:00Z`);
  return Math.round((endMs - startMs) / 86_400_000);
}

export type ReservationSpanInfo = {
  startDate: string;
  endDate: string;
  startMinutes: number;
  endMinutes: number;
  totalDays: number;
  isMultiDay: boolean;
  dates: string[];
};

export function getReservationSpan(
  reservation: Pick<AgendaReservation, "starts_at" | "ends_at">,
  timeZone: string,
): ReservationSpanInfo {
  const start = getDatePartsInTimeZone(reservation.starts_at, timeZone);
  const end = getDatePartsInTimeZone(reservation.ends_at, timeZone);
  let effectiveEndDate = end.date;
  let effectiveEndMinutes = end.totalMinutes;
  if (end.date > start.date && end.totalMinutes === 0) {
    effectiveEndDate = addCalendarDays(end.date, -1);
    effectiveEndMinutes = 24 * 60;
  }
  const totalDays = Math.max(1, diffCalendarDays(start.date, effectiveEndDate) + 1);
  const dates = Array.from({ length: totalDays }, (_, index) => addCalendarDays(start.date, index));
  return {
    startDate: start.date,
    endDate: effectiveEndDate,
    startMinutes: start.totalMinutes,
    endMinutes: effectiveEndMinutes,
    totalDays,
    isMultiDay: totalDays > 1,
    dates,
  };
}

export function doesReservationCoverDay(
  reservation: Pick<AgendaReservation, "starts_at" | "ends_at">,
  day: string,
  timeZone: string,
): boolean {
  const span = getReservationSpan(reservation, timeZone);
  return day >= span.startDate && day <= span.endDate;
}

export function getDayIndexForReservation(
  reservation: Pick<AgendaReservation, "starts_at" | "ends_at">,
  day: string,
  timeZone: string,
): { dayIndex: number; totalDays: number; badge: string | null } {
  const span = getReservationSpan(reservation, timeZone);
  if (!span.isMultiDay) return { dayIndex: 1, totalDays: 1, badge: null };
  const index = Math.min(span.totalDays, Math.max(1, diffCalendarDays(span.startDate, day) + 1));
  return {
    dayIndex: index,
    totalDays: span.totalDays,
    badge: `Serviço de ${span.totalDays} dias · Dia ${index}/${span.totalDays}`,
  };
}

export function formatShortDay(dateStr: string): string {
  const [, month, day] = dateStr.split("-");
  return `${day}/${month}`;
}

export function formatTimeHm(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function formatVehicleTitle(reservation: AgendaReservation): string {
  const vehicle = [reservation.vehicle_brand, reservation.vehicle_model].filter(Boolean).join(" ").trim();
  if (vehicle && reservation.vehicle_plate) return `${vehicle} · ${reservation.vehicle_plate}`;
  if (vehicle) return vehicle;
  if (reservation.vehicle_plate) return `Placa ${reservation.vehicle_plate}`;
  return reservation.kind === "block" ? reservation.block_reason || "Bloqueio de box" : "Reserva de box";
}

export function formatDurationSummary(reservation: AgendaReservation, timeZone: string): string {
  const span = getReservationSpan(reservation, timeZone);
  if (span.isMultiDay) {
    const listed =
      span.dates.length <= 3
        ? span.dates.map(formatShortDay).join(" e ")
        : `${formatShortDay(span.startDate)} a ${formatShortDay(span.endDate)}`;
    return `${span.totalDays} dias (${listed})`;
  }
  const diffMin = Math.max(15, Math.round((Date.parse(reservation.ends_at) - Date.parse(reservation.starts_at)) / 60_000));
  const hours = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  const durationText =
    hours > 0 && mins > 0
      ? `${hours}h${String(mins).padStart(2, "0")}`
      : hours > 0
        ? `${hours} ${hours === 1 ? "hora" : "horas"}`
        : `${mins} min`;
  return `${durationText} (${formatShortDay(span.startDate)} · ${formatSlotTimeRange(reservation.starts_at, reservation.ends_at, timeZone)})`;
}

export function formatQuoteRef(quoteId: string | null): string | null {
  if (!quoteId) return null;
  return `ORÇ. #${quoteId.slice(0, 6).toUpperCase()}`;
}

function buildWhatsAppHref(phone: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 10) return null;
  const normalized = digits.startsWith("55") ? digits : `55${digits}`;
  return `https://wa.me/${normalized}`;
}

type AgendaDetailPanelProps = {
  organizationId: string;
  reservation: AgendaReservation | null;
  resources: AgendaResource[];
  timeZone: string;
  writable: boolean;
  busy: boolean;
  onTransition: (reservationId: string, payload: TransitionReservationInput) => Promise<boolean>;
};

export function AgendaDetailPanel({
  organizationId,
  reservation,
  resources,
  timeZone,
  writable,
  busy,
  onTransition,
}: AgendaDetailPanelProps) {
  const [panelMode, setPanelMode] = useState<"view" | "reschedule" | "edit" | "confirm_no_show" | "confirm_cancel">("view");
  const [localError, setLocalError] = useState("");
  const [rescheduleResourceId, setRescheduleResourceId] = useState("");
  const [rescheduleStartDate, setRescheduleStartDate] = useState("");
  const [rescheduleStartTime, setRescheduleStartTime] = useState("08:00");
  const [rescheduleEndDate, setRescheduleEndDate] = useState("");
  const [rescheduleEndTime, setRescheduleEndTime] = useState("10:00");
  const [actionNote, setActionNote] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editBlockReason, setEditBlockReason] = useState("");
  const errorRef = useRef<HTMLParagraphElement>(null);

  function openReschedule() {
    if (!reservation) return;
    const start = getDatePartsInTimeZone(reservation.starts_at, timeZone);
    const end = getDatePartsInTimeZone(reservation.ends_at, timeZone);
    setRescheduleResourceId(reservation.resource_id);
    setRescheduleStartDate(start.date);
    setRescheduleStartTime(formatTimeHm(start.totalMinutes));
    setRescheduleEndDate(end.date);
    setRescheduleEndTime(formatTimeHm(end.totalMinutes));
    setActionNote("");
    setLocalError("");
    setPanelMode("reschedule");
  }

  function openEdit() {
    if (!reservation) return;
    setEditDescription(reservation.service_description);
    setEditNotes(reservation.operational_notes);
    setEditBlockReason(reservation.block_reason);
    setLocalError("");
    setPanelMode("edit");
  }

  function reportError(message: string) {
    setLocalError(message);
    requestAnimationFrame(() => errorRef.current?.focus());
  }

  async function handleConfirm() {
    if (!reservation || busy) return;
    setLocalError("");
    await onTransition(reservation.id, {
      action: "confirm",
      expected_revision: reservation.revision,
      note: "",
    });
  }

  async function handleRescheduleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reservation || busy) return;
    const startsAt = buildIsoInTimeZone(rescheduleStartDate, rescheduleStartTime, timeZone);
    const endsAt = buildIsoInTimeZone(rescheduleEndDate, rescheduleEndTime, timeZone);
    if (!startsAt || !endsAt || Date.parse(endsAt) <= Date.parse(startsAt)) {
      reportError("O horário de término precisa ser depois do início.");
      return;
    }
    setLocalError("");
    const ok = await onTransition(reservation.id, {
      action: "reschedule",
      expected_revision: reservation.revision,
      resource_id: rescheduleResourceId || reservation.resource_id,
      starts_at: startsAt,
      ends_at: endsAt,
      note: actionNote.trim(),
    });
    if (ok) setPanelMode("view");
  }

  async function handleEditSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reservation || busy) return;
    if (reservation.kind === "reservation" && !editDescription.trim()) {
      reportError("Descreva o serviço que será executado no dia.");
      return;
    }
    if (reservation.kind === "block" && !editBlockReason.trim()) {
      reportError("Informe o motivo do bloqueio do box.");
      return;
    }
    setLocalError("");
    const ok = await onTransition(reservation.id, {
      action: "update_details",
      expected_revision: reservation.revision,
      ...(reservation.kind === "reservation"
        ? { service_description: editDescription.trim() }
        : { block_reason: editBlockReason.trim() }),
      operational_notes: editNotes.trim(),
      note: "",
    });
    if (ok) setPanelMode("view");
  }

  async function handleNoShowConfirm() {
    if (!reservation || busy) return;
    setLocalError("");
    const ok = await onTransition(reservation.id, {
      action: "no_show",
      expected_revision: reservation.revision,
      note: actionNote.trim(),
    });
    if (ok) setPanelMode("view");
  }

  async function handleCancelConfirm() {
    if (!reservation || busy) return;
    setLocalError("");
    const ok = await onTransition(reservation.id, {
      action: "cancel",
      expected_revision: reservation.revision,
      note: actionNote.trim(),
    });
    if (ok) setPanelMode("view");
  }

  if (!reservation) {
    return (
      <aside className="agenda-detail-panel" aria-labelledby="agenda-detail-heading">
        <div className="agenda-detail-overline">
          <span id="agenda-detail-heading">DETALHES DA RESERVA</span>
        </div>
        <div className="agenda-empty-panel">
          <h2>Nenhuma reserva selecionada</h2>
          <p>
            Selecione uma reserva ou bloqueio na grade para ver a descrição completa do serviço, o box alocado, o histórico e as ações disponíveis.
          </p>
        </div>
        <div className="agenda-integrity-note">
          <span className="agenda-integrity-title">
            <Shield size={15} aria-hidden="true" />
            Integridade de horários
          </span>
          <p>
            Validação no servidor e no banco impede reservas simultâneas no mesmo box, inclusive em serviços de vários dias.
          </p>
        </div>
      </aside>
    );
  }

  const isBlock = reservation.kind === "block";
  const tone = getReservationTone(reservation);
  const statusLabel = getReservationStatusText(reservation);
  const span = getReservationSpan(reservation, timeZone);
  const quoteRef = formatQuoteRef(reservation.quote_document_id);
  const whatsappHref = buildWhatsAppHref(reservation.contact_phone);
  const activeSlot = isActiveSlotStatus(reservation.status);
  const vehicleName = [reservation.vehicle_brand, reservation.vehicle_model].filter(Boolean).join(" ").trim();
  const allocatedBox = resources.find(box => box.id === reservation.resource_id);
  const boxDisplay = allocatedBox?.description
    ? `${allocatedBox.name} · ${allocatedBox.description}`
    : reservation.resource_name;
  const eventTimeFmt = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone,
  });

  const canConfirm = writable && !isBlock && reservation.status === "pending_confirmation";
  const canStart = writable && !isBlock && reservation.status === "confirmed";
  const canComplete = writable && !isBlock && reservation.status === "in_progress";
  const canReschedule = writable && activeSlot;
  const canNoShow = writable && !isBlock && activeSlot;
  const canEdit = writable && (activeSlot || reservation.status === "completed");
  const canCancel = writable && (activeSlot || reservation.status === "no_show");

  return (
    <aside className="agenda-detail-panel" aria-labelledby="agenda-detail-heading">
      <div className="agenda-detail-overline">
        <span id="agenda-detail-heading">{isBlock ? "DETALHES DO BLOQUEIO" : "DETALHES DA RESERVA"}</span>
        {quoteRef && <span>{quoteRef}</span>}
      </div>

      <div className="agenda-detail-header">
        <h2>{isBlock ? reservation.block_reason || "Bloqueio operacional" : vehicleName || "Veículo sem nome"}</h2>
        {!isBlock ? (
          <p className="agenda-detail-sub">
            {reservation.vehicle_plate ? `Placa ${reservation.vehicle_plate}` : "Placa não informada"}
            {reservation.contact_name ? ` · ${reservation.contact_name}` : ""}
          </p>
        ) : (
          <p className="agenda-detail-sub">Bloqueia novas reservas concorrentes neste box.</p>
        )}
        {!isBlock && reservation.contact_phone && (
          <p className="agenda-detail-sub">
            {whatsappHref ? (
              <a className="agenda-whatsapp-link" href={whatsappHref} target="_blank" rel="noopener noreferrer">
                WhatsApp: {reservation.contact_phone}
              </a>
            ) : (
              <>WhatsApp: {reservation.contact_phone}</>
            )}
          </p>
        )}
      </div>

      <dl className="agenda-detail-facts">
        {!isBlock && (
          <div className="agenda-detail-fact">
            <dt>Serviço</dt>
            <dd>{reservation.service_name || "Serviço não especificado"}</dd>
          </div>
        )}
        <div className="agenda-detail-fact">
          <dt>Duração</dt>
          <dd>{formatDurationSummary(reservation, timeZone)}</dd>
        </div>
        <div className="agenda-detail-fact">
          <dt>Box alocado</dt>
          <dd>{boxDisplay}</dd>
        </div>
        {!isBlock && (
          <div className="agenda-detail-fact">
            <dt>Orçamento</dt>
            <dd className={reservation.quote_status === "approved" ? "agenda-tone-confirmed" : undefined}>
              {reservation.quote_document_id ? (
                <Link
                  prefetch={false}
                  href={`/app/sales/proposals?${new URLSearchParams({
                    organization: organizationId,
                    mode: "quotes",
                    id: reservation.quote_document_id,
                  })}`}
                >
                  {reservation.quote_status === "approved" ? "Aprovado" : getQuoteStatusText(reservation.quote_status)}
                </Link>
              ) : (
                "Reserva avulsa"
              )}
            </dd>
          </div>
        )}
        <div className="agenda-detail-fact">
          <dt>Status</dt>
          <dd className={`agenda-tone-${tone === "block" ? "cancelled" : tone}`}>{statusLabel}</dd>
        </div>
      </dl>

      {!isBlock && (
        <section className="agenda-detail-section" aria-labelledby="detail-service-desc">
          <h3 id="detail-service-desc">Descrição do serviço no dia</h3>
          <div className="agenda-detail-text">
            {reservation.service_description || "Nenhuma descrição informada."}
          </div>
        </section>
      )}

      {reservation.operational_notes && (
        <section className="agenda-detail-section" aria-labelledby="detail-op-notes">
          <h3 id="detail-op-notes">Observações operacionais</h3>
          <p className="agenda-detail-note-text">{reservation.operational_notes}</p>
        </section>
      )}

      <div className="agenda-integrity-note">
        <span className="agenda-integrity-title">
          <Shield size={15} aria-hidden="true" />
          Integridade de horários
        </span>
        <p>
          Validação no servidor e no banco impede reservas simultâneas no {reservation.resource_name}
          {span.isMultiDay ? ` durante os ${span.totalDays} dias do serviço.` : " neste intervalo."}
        </p>
      </div>

      {localError && (
        <p ref={errorRef} tabIndex={-1} role="alert" className="agenda-field-error">
          {localError}
        </p>
      )}

      {panelMode === "reschedule" && (
        <form className="agenda-inline-form" onSubmit={event => void handleRescheduleSubmit(event)}>
          <h3>Remarcar horário</h3>
          <label>
            Box
            <select
              value={rescheduleResourceId}
              onChange={event => setRescheduleResourceId(event.target.value)}
              disabled={busy}
            >
              {resources.map(box => (
                <option key={box.id} value={box.id}>
                  {box.name}
                  {box.description ? ` · ${box.description}` : ""}
                </option>
              ))}
            </select>
          </label>
          <div className="agenda-form-row">
            <label>
              Data de início
              <input
                type="date"
                required
                value={rescheduleStartDate}
                onChange={event => {
                  const next = event.target.value;
                  setRescheduleStartDate(next);
                  if (rescheduleEndDate < next) setRescheduleEndDate(next);
                }}
                disabled={busy}
              />
            </label>
            <label>
              Hora de início
              <input
                type="time"
                required
                value={rescheduleStartTime}
                onChange={event => setRescheduleStartTime(event.target.value)}
                disabled={busy}
              />
            </label>
          </div>
          <div className="agenda-form-row">
            <label>
              Data de término
              <input
                type="date"
                required
                min={rescheduleStartDate}
                value={rescheduleEndDate}
                onChange={event => setRescheduleEndDate(event.target.value)}
                disabled={busy}
              />
            </label>
            <label>
              Hora de término
              <input
                type="time"
                required
                value={rescheduleEndTime}
                onChange={event => setRescheduleEndTime(event.target.value)}
                disabled={busy}
              />
            </label>
          </div>
          <label>
            Motivo da remarcação (opcional)
            <input
              type="text"
              maxLength={400}
              value={actionNote}
              onChange={event => setActionNote(event.target.value)}
              placeholder="Ex.: cliente solicitou período da tarde"
              disabled={busy}
            />
          </label>
          <div className="agenda-detail-actions-row">
            <Button variant="secondary" disabled={busy} onClick={() => setPanelMode("view")}>
              Cancelar
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Salvando…" : "Salvar horário"}
            </Button>
          </div>
        </form>
      )}

      {panelMode === "edit" && (
        <form className="agenda-inline-form" onSubmit={event => void handleEditSubmit(event)}>
          <h3>{isBlock ? "Editar bloqueio" : "Editar descrição"}</h3>
          {isBlock ? (
            <label>
              Motivo do bloqueio
              <input
                type="text"
                required
                maxLength={400}
                value={editBlockReason}
                onChange={event => setEditBlockReason(event.target.value)}
                disabled={busy}
              />
            </label>
          ) : (
            <label>
              Descrição do serviço no dia
              <textarea
                required
                maxLength={1200}
                value={editDescription}
                onChange={event => setEditDescription(event.target.value)}
                disabled={busy}
              />
            </label>
          )}
          <label>
            Observações operacionais
            <textarea
              maxLength={1200}
              value={editNotes}
              onChange={event => setEditNotes(event.target.value)}
              disabled={busy}
            />
          </label>
          <div className="agenda-detail-actions-row">
            <Button variant="secondary" disabled={busy} onClick={() => setPanelMode("view")}>
              Cancelar
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Salvando…" : "Salvar alterações"}
            </Button>
          </div>
        </form>
      )}

      {panelMode === "confirm_no_show" && (
        <div className="agenda-inline-confirm" role="region" aria-label="Confirmar registro de falta">
          <p>
            Registrar falta libera o horário do <strong>{reservation.resource_name}</strong> e mantém o histórico do atendimento.
          </p>
          <label className="agenda-field">
            <span>Observação (opcional)</span>
            <input
              type="text"
              maxLength={400}
              value={actionNote}
              onChange={event => setActionNote(event.target.value)}
              placeholder="Ex.: cliente não compareceu após 30 min"
              disabled={busy}
            />
          </label>
          <div className="agenda-detail-actions-row">
            <Button variant="secondary" disabled={busy} onClick={() => setPanelMode("view")}>
              Voltar
            </Button>
            <Button
              variant="secondary"
              className="agenda-btn-danger"
              disabled={busy}
              onClick={() => void handleNoShowConfirm()}
            >
              {busy ? "Registrando…" : "Confirmar falta"}
            </Button>
          </div>
        </div>
      )}

      {panelMode === "confirm_cancel" && (
        <div className="agenda-inline-confirm" role="region" aria-label="Confirmar cancelamento">
          <p>
            {isBlock ? "Cancelar este bloqueio" : "Excluir este serviço"} libera o horário no <strong>{reservation.resource_name}</strong> e mantém o histórico da falta.
          </p>
          <label className="agenda-field">
            <span>Motivo (opcional)</span>
            <input
              type="text"
              maxLength={400}
              value={actionNote}
              onChange={event => setActionNote(event.target.value)}
              placeholder={isBlock ? "Ex.: manutenção concluída antes" : "Ex.: cliente cancelou pelo WhatsApp"}
              disabled={busy}
            />
          </label>
          <div className="agenda-detail-actions-row">
            <Button variant="secondary" disabled={busy} onClick={() => setPanelMode("view")}>
              Voltar
            </Button>
            <Button
              variant="secondary"
              className="agenda-btn-danger"
              disabled={busy}
              onClick={() => void handleCancelConfirm()}
            >
              {busy ? "Excluindo…" : isBlock ? "Cancelar bloqueio" : "Excluir serviço"}
            </Button>
          </div>
        </div>
      )}

      {writable && panelMode === "view" && (
        <div className="agenda-detail-actions">
          {canConfirm && (
            <Button variant="primary" disabled={busy} onClick={() => void handleConfirm()}>
              <CheckCircle2 size={16} aria-hidden="true" />
              {busy ? "Confirmando…" : "Confirmar reserva no box"}
            </Button>
          )}
          {canStart && (
            <Button variant="primary" disabled={busy} onClick={() => void onTransition(reservation.id, { action: "start", expected_revision: reservation.revision, note: "" })}>
              <Clock size={16} aria-hidden="true" />
              {busy ? "Salvando…" : "Marcar em andamento"}
            </Button>
          )}
          {canComplete && (
            <Button variant="primary" disabled={busy} onClick={() => void onTransition(reservation.id, { action: "complete", expected_revision: reservation.revision, note: "" })}>
              <CheckCircle2 size={16} aria-hidden="true" />
              {busy ? "Salvando…" : "Marcar como finalizado"}
            </Button>
          )}
          {(canReschedule || canNoShow) && (
            <div className={canReschedule && canNoShow ? "agenda-detail-actions-row" : undefined}>
              {canReschedule && (
                <Button variant="secondary" disabled={busy} onClick={openReschedule}>
                  <CalendarClock size={15} aria-hidden="true" />
                  Remarcar
                </Button>
              )}
              {canNoShow && (
                <Button
                  variant="secondary"
                  className="agenda-btn-danger"
                  disabled={busy}
                  onClick={() => {
                    setActionNote("");
                    setPanelMode("confirm_no_show");
                  }}
                >
                  <XCircle size={15} aria-hidden="true" />
                  Registrar falta
                </Button>
              )}
            </div>
          )}
          {(canEdit || canCancel) && (
            <div className={canEdit && canCancel ? "agenda-detail-actions-row" : undefined}>
              {canEdit && (
                <Button variant="secondary" disabled={busy} onClick={openEdit}>
                  <Edit3 size={15} aria-hidden="true" />
                  {isBlock ? "Editar bloqueio" : "Editar descrição"}
                </Button>
              )}
              {canCancel && (
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    setActionNote("");
                    setPanelMode("confirm_cancel");
                  }}
                >
                  {isBlock ? "Cancelar bloqueio" : "Excluir serviço"}
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      {reservation.events.length > 0 && (
        <details className="agenda-history">
          <summary>
            <span>Histórico ({reservation.events.length})</span>
            <Clock size={14} aria-hidden="true" />
          </summary>
          <ul className="agenda-history-list" role="list">
            {reservation.events.map(ev => (
              <li key={ev.id}>
                <strong>{reservationEventLabels[ev.action] ?? ev.action}</strong>
                {ev.note && <span>{ev.note}</span>}
                <time dateTime={ev.created_at}>{eventTimeFmt.format(new Date(ev.created_at))}</time>
              </li>
            ))}
          </ul>
        </details>
      )}
    </aside>
  );
}

export function computeEffectiveHoursRange(
  reservations: AgendaReservation[],
  dayFilter: string | null,
  preferredStart: number,
  preferredEnd: number,
  timeZone: string,
): { startHour: number; endHour: number } {
  let startHour = preferredStart || DEFAULT_AGENDA_START_HOUR;
  let endHour = preferredEnd || DEFAULT_AGENDA_END_HOUR;

  for (const item of reservations) {
    if (dayFilter && !doesReservationCoverDay(item, dayFilter, timeZone)) continue;
    const span = getReservationSpan(item, timeZone);
    if (!dayFilter || span.startDate === dayFilter) {
      startHour = Math.min(startHour, Math.floor(span.startMinutes / 60));
    }
    if (!dayFilter || span.endDate === dayFilter) {
      endHour = Math.max(endHour, Math.min(24, Math.ceil(span.endMinutes / 60)));
    }
  }
  return {
    startHour: Math.max(0, Math.min(22, startHour)),
    endHour: Math.max(startHour + 1, Math.min(24, endHour)),
  };
}
