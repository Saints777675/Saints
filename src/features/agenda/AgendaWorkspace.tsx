"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Lock, Plus } from "lucide-react";
import { Button } from "@/components/ui/controls";
import { addCalendarDays, workspaceDate } from "@/features/crm/follow-ups";
import {
  DEFAULT_AGENDA_END_HOUR,
  DEFAULT_AGENDA_START_HOUR,
  agendaUrl,
  agendaWeekBounds,
  isActiveSlotStatus,
  type AgendaFormOptions,
  type AgendaQuotePrefill,
  type AgendaReservation,
  type AgendaSnapshot,
  type AgendaView,
  type CreateReservationInput,
  type CreateReservationResult,
  type TransitionReservationInput,
  type TransitionReservationResult,
} from "./agenda-contract";
import { AgendaDayGrid, type OptimisticAgendaMove } from "./AgendaDayGrid";
import { AgendaWeekGrid } from "./AgendaWeekGrid";
import {
  AgendaDetailPanel,
  buildIsoInTimeZone,
  computeEffectiveHoursRange,
} from "./AgendaDetailPanel";
import { AgendaReservationDialog, type ReservationDialogSlot } from "./AgendaReservationDialog";
import { AgendaBlockDialog } from "./AgendaBlockDialog";
import "@/styles/agenda.css";

const MONTH_UPPER = [
  "JANEIRO",
  "FEVEREIRO",
  "MARÇO",
  "ABRIL",
  "MAIO",
  "JUNHO",
  "JULHO",
  "AGOSTO",
  "SETEMBRO",
  "OUTUBRO",
  "NOVEMBRO",
  "DEZEMBRO",
] as const;

const MONTH_SHORT = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
] as const;

function formatPeriodOverline(view: AgendaView, date: string, rangeStart: string, rangeEnd: string): string {
  const weekday = (isoDate: string) =>
    new Intl.DateTimeFormat("pt-BR", { weekday: "long", timeZone: "UTC" }).format(
      new Date(`${isoDate}T12:00:00Z`),
    );
  const parseParts = (isoDate: string) => {
    const [, m, d] = isoDate.split("-").map(Number);
    return { day: d, month: MONTH_UPPER[(m ?? 1) - 1] ?? "" };
  };
  if (view === "day") {
    const p = parseParts(date);
    return `OPERAÇÃO POR BOX · ${weekday(date)} · ${p.day} DE ${p.month}`;
  }
  const start = parseParts(rangeStart);
  const end = parseParts(rangeEnd);
  if (start.month === end.month) {
    return `OPERAÇÃO POR BOX · ${start.day} A ${end.day} DE ${end.month}`;
  }
  return `OPERAÇÃO POR BOX · ${start.day} DE ${start.month} A ${end.day} DE ${end.month}`;
}

function formatDayPillLabel(date: string): string {
  const [, m, d] = date.split("-").map(Number);
  const dayName = new Intl.DateTimeFormat("pt-BR", { weekday: "short", timeZone: "UTC" })
    .format(new Date(`${date}T12:00:00Z`))
    .replace(".", "");
  return `${dayName} · ${String(d).padStart(2, "0")} ${MONTH_SHORT[(m ?? 1) - 1] ?? ""}`;
}

const HOUR_PRESETS = [
  { key: "8-18", label: "08:00–18:00", start: DEFAULT_AGENDA_START_HOUR, end: DEFAULT_AGENDA_END_HOUR },
  { key: "7-20", label: "07:00–20:00", start: 7, end: 20 },
  { key: "6-22", label: "06:00–22:00", start: 6, end: 22 },
] as const;

type AgendaWorkspaceProps = {
  initialSnapshot: AgendaSnapshot;
  initialOptions: AgendaFormOptions;
  initialPrefillQuote: AgendaQuotePrefill | null;
  initialOpenCreate: boolean;
  initialReservationId?: string;
  quotePrefillError?: string;
};

function pickInitialSelection(reservations: AgendaReservation[], preferredId?: string): string | null {
  if (preferredId && reservations.some(item => item.id === preferredId)) return preferredId;
  const firstActive = reservations.find(item => item.kind === "reservation" && isActiveSlotStatus(item.status));
  return firstActive?.id ?? reservations[0]?.id ?? null;
}

export function AgendaWorkspace({
  initialSnapshot,
  initialOptions,
  initialPrefillQuote,
  initialOpenCreate,
  initialReservationId,
  quotePrefillError,
}: AgendaWorkspaceProps) {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<AgendaSnapshot>(() => ({
    ...initialSnapshot,
    reservations: initialSnapshot.reservations.filter(
      item => item.status !== "cancelled" && item.status !== "rescheduled",
    ),
  }));
  const [options, setOptions] = useState<AgendaFormOptions>(initialOptions);
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    pickInitialSelection(
      initialSnapshot.reservations.filter(
        item => item.status !== "cancelled" && item.status !== "rescheduled",
      ),
      initialReservationId,
    ),
  );
  const [hourPreset, setHourPreset] = useState<string>("8-18");
  const [pendingSunday, setPendingSunday] = useState<boolean | null>(null);
  const [loadingBoard, setLoadingBoard] = useState(false);
  const [mutating, setMutating] = useState(false);
  const [optimisticMove, setOptimisticMove] = useState<OptimisticAgendaMove | null>(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [boardError, setBoardError] = useState(quotePrefillError ?? "");

  const [reservationDialogOpen, setReservationDialogOpen] = useState(
    Boolean(initialSnapshot.canWrite && (initialOpenCreate || initialPrefillQuote)),
  );
  const [reservationDialogNonce, setReservationDialogNonce] = useState(0);
  const [dialogSlot, setDialogSlot] = useState<ReservationDialogSlot | null>(null);
  const [prefillQuote, setPrefillQuote] = useState<AgendaQuotePrefill | null>(initialPrefillQuote);
  const [blockDialogOpen, setBlockDialogOpen] = useState(false);
  const [blockDialogNonce, setBlockDialogNonce] = useState(0);
  const [dialogError, setDialogError] = useState("");
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const boardRequestRef = useRef(0);

  const todayDate = useMemo(() => workspaceDate(snapshot.timeZone), [snapshot.timeZone]);
  const weekBounds = useMemo(
    () => agendaWeekBounds(snapshot.date, snapshot.includeSunday),
    [snapshot.date, snapshot.includeSunday],
  );

  const selectedReservation = useMemo(
    () => snapshot.reservations.find(item => item.id === selectedId) ?? null,
    [snapshot.reservations, selectedId],
  );

  const activePreset = HOUR_PRESETS.find(item => item.key === hourPreset) ?? HOUR_PRESETS[0];
  const effectiveHours = useMemo(
    () =>
      computeEffectiveHoursRange(
        snapshot.reservations,
        snapshot.view === "day" ? snapshot.date : null,
        activePreset.start,
        activePreset.end,
        snapshot.timeZone,
      ),
    [snapshot.reservations, snapshot.view, snapshot.date, activePreset.start, activePreset.end, snapshot.timeZone],
  );

  const fetchBoard = useCallback(
    async (
      next: {
        view: AgendaView;
        date: string;
        resourceId: string | null;
        includeSunday: boolean;
      },
      opts?: { syncUrl?: boolean; refreshOptions?: boolean; selectId?: string | null },
    ) => {
      const org = snapshot.organizationId;
      const requestId = ++boardRequestRef.current;
      setLoadingBoard(true);
      setBoardError("");
      try {
        const params = new URLSearchParams({
          view: next.view,
          date: next.date,
        });
        if (next.resourceId) params.set("box", next.resourceId);
        if (next.includeSunday) params.set("sunday", "1");
        if (opts?.refreshOptions) params.set("includeOptions", "1");

        const response = await fetch(`/api/v1/organizations/${org}/agenda?${params}`, {
          cache: "no-store",
        });
        const payload = await response.json();
        if (requestId !== boardRequestRef.current) return;
        if (!response.ok) {
          throw new Error(payload.error?.message ?? "Não foi possível carregar a agenda.");
        }
        const data = payload.data as AgendaSnapshot & { options?: AgendaFormOptions };
        const nextSnapshot: AgendaSnapshot = {
          organizationId: data.organizationId,
          timeZone: data.timeZone,
          view: data.view,
          date: data.date,
          rangeStart: data.rangeStart,
          rangeEnd: data.rangeEnd,
          includeSunday: data.includeSunday,
          resourceId: data.resourceId,
          canWrite: data.canWrite,
          resources: data.resources,
          reservations: data.reservations.filter(
            item => item.status !== "cancelled" && item.status !== "rescheduled",
          ),
        };
        setSnapshot(nextSnapshot);
        if (data.options) setOptions(data.options);

        const desired = opts?.selectId !== undefined ? opts.selectId : selectedId;
        setSelectedId(pickInitialSelection(nextSnapshot.reservations, desired ?? undefined));

        if (opts?.syncUrl !== false && typeof window !== "undefined") {
          window.history.replaceState(
            null,
            "",
            agendaUrl(org, {
              view: next.view,
              date: next.date,
              box: next.resourceId,
              includeSunday: next.includeSunday,
              reservationId: opts?.selectId ?? undefined,
            }),
          );
        }
      } catch (failure) {
        if (requestId !== boardRequestRef.current) return;
        setBoardError(failure instanceof Error ? failure.message : "A agenda está indisponível. Tente novamente.");
      } finally {
        if (requestId === boardRequestRef.current) setLoadingBoard(false);
      }
    },
    [snapshot.organizationId, selectedId],
  );

  function switchView(nextView: AgendaView) {
    if (nextView === snapshot.view) return;
    void fetchBoard({
      view: nextView,
      date: snapshot.date,
      resourceId: nextView === "day" ? null : snapshot.resourceId,
      includeSunday: snapshot.includeSunday,
    });
  }

  function stepDate(direction: -1 | 1) {
    const delta = snapshot.view === "week" ? 7 * direction : direction;
    void fetchBoard({
      view: snapshot.view,
      date: addCalendarDays(snapshot.date, delta),
      resourceId: snapshot.resourceId,
      includeSunday: snapshot.includeSunday,
    });
  }

  function jumpToday() {
    void fetchBoard({
      view: snapshot.view,
      date: todayDate,
      resourceId: snapshot.resourceId,
      includeSunday: snapshot.includeSunday,
    });
  }

  function openReservationDialog(slot?: ReservationDialogSlot) {
    if (!snapshot.canWrite) return;
    returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setDialogSlot(slot ?? { date: snapshot.date, startTime: `${String(effectiveHours.startHour).padStart(2, "0")}:00` });
    setPrefillQuote(null);
    setDialogError("");
    setReservationDialogNonce(n => n + 1);
    setReservationDialogOpen(true);
  }

  function openBlockDialog() {
    if (!snapshot.canWrite) return;
    returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setDialogError("");
    setBlockDialogNonce(n => n + 1);
    setBlockDialogOpen(true);
  }

  function closeDialogs(saved = false) {
    const hadInitialIntent = Boolean(prefillQuote || initialOpenCreate);
    setReservationDialogOpen(false);
    setBlockDialogOpen(false);
    setDialogError("");
    setPrefillQuote(null);
    if (hadInitialIntent && !saved) {
      router.replace(
        agendaUrl(snapshot.organizationId, {
          view: snapshot.view,
          date: snapshot.date,
          box: snapshot.resourceId,
          includeSunday: snapshot.includeSunday,
        }),
        { scroll: false },
      );
    }
    requestAnimationFrame(() => returnFocusRef.current?.focus());
  }

  async function handleCreate(payload: CreateReservationInput): Promise<boolean> {
    setMutating(true);
    setDialogError("");
    setStatusMessage("");
    try {
      const response = await fetch(`/api/v1/organizations/${snapshot.organizationId}/agenda`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await response.json();
      if (!response.ok) {
        setDialogError(json.error?.message ?? "Não foi possível salvar no horário escolhido.");
        return false;
      }
      const created = json.data as CreateReservationResult;
      const createdDate = new Intl.DateTimeFormat("en-CA", {
        timeZone: snapshot.timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date(created.reservation.starts_at));

      const shouldMoveDate =
        snapshot.view === "day"
          ? createdDate !== snapshot.date
          : createdDate < snapshot.rangeStart || createdDate > snapshot.rangeEnd;

      await fetchBoard(
        {
          view: snapshot.view,
          date: shouldMoveDate ? createdDate : snapshot.date,
          resourceId: snapshot.resourceId,
          includeSunday: snapshot.includeSunday,
        },
        { refreshOptions: true, selectId: created.reservation.id },
      );

      setStatusMessage(
        payload.kind === "block"
          ? `Bloqueio registrado no ${created.reservation.resource_name}.`
          : `Reserva criada no ${created.reservation.resource_name}.`,
      );
      return true;
    } catch {
      setDialogError("Não foi possível concluir o agendamento. Verifique sua conexão e tente novamente.");
      return false;
    } finally {
      setMutating(false);
    }
  }

  async function handleTransition(reservationId: string, payload: TransitionReservationInput): Promise<boolean> {
    setMutating(true);
    setBoardError("");
    setStatusMessage("");
    try {
      const response = await fetch(
        `/api/v1/organizations/${snapshot.organizationId}/agenda/${reservationId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const json = await response.json();
      if (!response.ok) {
        if (response.status === 409 && json.error?.code === "reservation_conflict") {
          await fetchBoard({
            view: snapshot.view,
            date: snapshot.date,
            resourceId: snapshot.resourceId,
            includeSunday: snapshot.includeSunday,
          });
        }
        setBoardError(json.error?.message ?? "Não foi possível atualizar a reserva.");
        return false;
      }
      const updated = json.data as TransitionReservationResult;
      const nextDate = new Intl.DateTimeFormat("en-CA", {
        timeZone: snapshot.timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date(updated.reservation.starts_at));

      const shouldMoveDate =
        payload.action === "reschedule" &&
        (snapshot.view === "day"
          ? nextDate !== snapshot.date
          : nextDate < snapshot.rangeStart || nextDate > snapshot.rangeEnd);

      await fetchBoard(
        {
          view: snapshot.view,
          date: shouldMoveDate ? nextDate : snapshot.date,
          resourceId: snapshot.resourceId,
          includeSunday: snapshot.includeSunday,
        },
        { selectId: updated.reservation.id },
      );

      const actionMessages: Record<TransitionReservationInput["action"], string> = {
        confirm: "Reserva confirmada no box.",
        start: "Serviço marcado como em andamento.",
        reschedule: "Horário remarcado com validação de disponibilidade.",
        no_show: "Falta registrada e horário liberado no box.",
        cancel: "Cancelamento registrado e horário liberado.",
        complete: "Serviço marcado como concluído.",
        update_details: "Detalhes atualizados na reserva.",
      };
      setStatusMessage(actionMessages[payload.action]);
      return true;
    } catch {
      setBoardError("Não foi possível atualizar a reserva. Verifique sua conexão e tente novamente.");
      return false;
    } finally {
      setMutating(false);
    }
  }

  async function handleDropReschedule(
    reservation: AgendaReservation,
    targetBoxId: string,
    targetStartTime: string,
  ): Promise<void> {
    if (!snapshot.canWrite || mutating || loadingBoard || !isActiveSlotStatus(reservation.status)) {
      return;
    }
    const targetBox = snapshot.resources.find(box => box.id === targetBoxId);
    if (!targetBox) return;

    const startsAt = buildIsoInTimeZone(snapshot.date, targetStartTime, snapshot.timeZone);
    if (!startsAt) return;

    const durationMs = Math.max(
      15 * 60 * 1000,
      Date.parse(reservation.ends_at) - Date.parse(reservation.starts_at),
    );
    const endsAt = new Date(Date.parse(startsAt) + durationMs).toISOString();

    if (
      targetBoxId === reservation.resource_id &&
      Date.parse(startsAt) === Date.parse(reservation.starts_at)
    ) {
      return;
    }

    setMutating(true);
    setBoardError("");
    setStatusMessage("");
    setOptimisticMove({
      reservationId: reservation.id,
      resourceId: targetBoxId,
      resourceName: targetBox.name,
      startsAt,
      endsAt,
    });

    try {
      const response = await fetch(
        `/api/v1/organizations/${snapshot.organizationId}/agenda/${reservation.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "reschedule",
            expected_revision: reservation.revision,
            resource_id: targetBoxId,
            starts_at: startsAt,
            ends_at: endsAt,
            note: "",
          } satisfies TransitionReservationInput),
        },
      );
      let json: { data?: TransitionReservationResult; error?: { code?: string; message?: string } } = {};
      try {
        json = (await response.json()) as typeof json;
      } catch {
        json = {};
      }

      if (!response.ok || !json.data) {
        setOptimisticMove(null);
        setSelectedId(reservation.id);
        if (response.status === 409) {
          const code = json.error?.code;
          if (code === "slot_conflict") {
            setBoardError(
              "Conflito de horário: este box já está ocupado nesse intervalo. A reserva foi mantida no horário original.",
            );
          } else if (code === "conflict") {
            setBoardError(
              "Esta reserva foi alterada recentemente. A posição original foi restaurada; atualize a agenda.",
            );
          } else {
            setBoardError(
              json.error?.message ??
                "Conflito de horário: este box já está ocupado nesse intervalo. A reserva foi mantida no horário original.",
            );
          }
        } else {
          setBoardError(
            json.error?.message ??
              "Não foi possível remarcar o horário. A posição original foi restaurada.",
          );
        }
        return;
      }

      const updated = json.data;
      const nextDate = new Intl.DateTimeFormat("en-CA", {
        timeZone: snapshot.timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date(updated.reservation.starts_at));

      const shouldMoveDate =
        snapshot.view === "day"
          ? nextDate !== snapshot.date
          : nextDate < snapshot.rangeStart || nextDate > snapshot.rangeEnd;

      await fetchBoard(
        {
          view: snapshot.view,
          date: shouldMoveDate ? nextDate : snapshot.date,
          resourceId: snapshot.resourceId,
          includeSunday: snapshot.includeSunday,
        },
        { selectId: updated.reservation.id },
      );
      setOptimisticMove(null);
      setStatusMessage(`Horário remarcado para ${targetBox.name} às ${targetStartTime}.`);
    } catch {
      setOptimisticMove(null);
      setSelectedId(reservation.id);
      setBoardError(
        "Não foi possível remarcar o horário. A posição original foi restaurada; tente novamente.",
      );
    } finally {
      setMutating(false);
    }
  }

  const periodOverline = formatPeriodOverline(
    snapshot.view,
    snapshot.date,
    snapshot.rangeStart,
    snapshot.rangeEnd,
  );

  return (
    <div className="agenda-page" aria-busy={loadingBoard || mutating}>
      <header className="agenda-header">
        <div className="agenda-heading">
          <span className="agenda-overline">{periodOverline}</span>
          <h1>Agenda</h1>
          <p className="agenda-subtitle">
            Reservas vinculadas a orçamento, veículo, serviço e box, com proteção contra horários sobrepostos.
          </p>
        </div>

        <div className="agenda-header-actions">
          <div className="agenda-segmented" role="group" aria-label="Alternar visualização da agenda">
            <button
              type="button"
              aria-pressed={snapshot.view === "day"}
              onClick={() => switchView("day")}
            >
              {formatDayPillLabel(snapshot.date)}
            </button>
            <button
              type="button"
              aria-pressed={snapshot.view === "week"}
              onClick={() => switchView("week")}
            >
              Semana
            </button>
          </div>

          {snapshot.canWrite && (
            <>
              <Button variant="secondary" disabled={mutating} onClick={openBlockDialog}>
                <Lock size={14} aria-hidden="true" />
                Bloquear horário
              </Button>
              <Button variant="primary" disabled={mutating} onClick={() => openReservationDialog()}>
                <Plus size={15} aria-hidden="true" />
                Nova reserva
              </Button>
            </>
          )}
        </div>
      </header>

      <section className="agenda-toolbar" aria-label="Controles de período e filtros da agenda">
        <div className="agenda-nav-group">
          <button
            type="button"
            className="agenda-nav-btn"
            aria-label={snapshot.view === "week" ? "Semana anterior" : "Dia anterior"}
            disabled={loadingBoard}
            onClick={() => stepDate(-1)}
          >
            <ChevronLeft size={16} aria-hidden="true" />
            Anterior
          </button>
          <button type="button" className="agenda-nav-btn" disabled={loadingBoard} onClick={jumpToday}>
            Hoje
          </button>
          <button
            type="button"
            className="agenda-nav-btn"
            aria-label={snapshot.view === "week" ? "Próxima semana" : "Próximo dia"}
            disabled={loadingBoard}
            onClick={() => stepDate(1)}
          >
            {snapshot.view === "week" ? "Próxima" : "Próximo"}
            <ChevronRight size={16} aria-hidden="true" />
          </button>

          <label className="agenda-date-picker">
            <span className="sr-only">Escolher data da agenda</span>
            <input
              type="date"
              value={snapshot.date}
              disabled={loadingBoard}
              onChange={event => {
                if (!event.target.value) return;
                void fetchBoard({
                  view: snapshot.view,
                  date: event.target.value,
                  resourceId: snapshot.resourceId,
                  includeSunday: snapshot.includeSunday,
                });
              }}
            />
          </label>
        </div>

        <div className="agenda-filter-group">
          {snapshot.view === "day" && (
            <label className="agenda-inline-field">
              Horários
              <select
                className="agenda-filter-select"
                value={hourPreset}
                onChange={event => setHourPreset(event.target.value)}
              >
                {HOUR_PRESETS.map(preset => (
                  <option key={preset.key} value={preset.key}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          {snapshot.view === "week" && (
            <>
              <label className="agenda-inline-field">
                Box
                <select
                  className="agenda-filter-select"
                  value={snapshot.resourceId ?? ""}
                  disabled={loadingBoard}
                  onChange={event => {
                    const nextBox = event.target.value || null;
                    void fetchBoard({
                      view: "week",
                      date: snapshot.date,
                      resourceId: nextBox,
                      includeSunday: snapshot.includeSunday,
                    });
                  }}
                >
                  <option value="">Todos os boxes</option>
                  {snapshot.resources.map(box => (
                    <option key={box.id} value={box.id}>
                      {box.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="agenda-sunday-toggle">
                <input
                  type="checkbox"
                  checked={pendingSunday ?? snapshot.includeSunday}
                  disabled={loadingBoard}
                  onChange={event => {
                    const nextIncludeSunday = event.target.checked;
                    setPendingSunday(nextIncludeSunday);
                    void fetchBoard({
                      view: "week",
                      date: snapshot.date,
                      resourceId: snapshot.resourceId,
                      includeSunday: nextIncludeSunday,
                    }).finally(() => setPendingSunday(null));
                  }}
                />
                <span>{(pendingSunday ?? snapshot.includeSunday) ? "Seg–Dom" : "Seg–Sáb"}</span>
              </label>
            </>
          )}
        </div>
      </section>

      {boardError && (
        <p className="agenda-status-banner" role="alert">
          {boardError}
        </p>
      )}

      {!boardError && statusMessage && (
        <p className="agenda-status-banner" role="status">
          {statusMessage}
        </p>
      )}

      <div className="agenda-layout">
        {snapshot.view === "day" ? (
          <AgendaDayGrid
            date={snapshot.date}
            timeZone={snapshot.timeZone}
            resources={snapshot.resources}
            reservations={snapshot.reservations}
            selectedId={selectedId}
            startHour={effectiveHours.startHour}
            endHour={effectiveHours.endHour}
            writable={snapshot.canWrite}
            busy={mutating || loadingBoard}
            optimisticMove={optimisticMove}
            onSelect={item => setSelectedId(item.id)}
            onPickSlot={slot => openReservationDialog(slot)}
            onDropReschedule={(reservation, targetBoxId, targetStartTime) => {
              void handleDropReschedule(reservation, targetBoxId, targetStartTime);
            }}
          />
        ) : (
          <AgendaWeekGrid
            days={weekBounds.days}
            todayDate={todayDate}
            timeZone={snapshot.timeZone}
            resources={snapshot.resources}
            selectedResourceId={snapshot.resourceId}
            reservations={snapshot.reservations}
            selectedId={selectedId}
            startHour={effectiveHours.startHour}
            writable={snapshot.canWrite}
            onSelect={item => setSelectedId(item.id)}
            onPickSlot={slot => openReservationDialog(slot)}
          />
        )}

        <AgendaDetailPanel
          key={selectedReservation ? `${selectedReservation.id}:${selectedReservation.revision}` : "empty"}
          organizationId={snapshot.organizationId}
          reservation={selectedReservation}
          resources={snapshot.resources}
          timeZone={snapshot.timeZone}
          writable={snapshot.canWrite}
          busy={mutating}
          onTransition={handleTransition}
        />
      </div>

      {snapshot.canWrite && (
        <>
          <AgendaReservationDialog
            key={`res-${reservationDialogNonce}`}
            open={reservationDialogOpen}
            timeZone={snapshot.timeZone}
            defaultDate={snapshot.date}
            options={options}
            slot={dialogSlot}
            prefillQuote={prefillQuote}
            busy={mutating}
            submitError={dialogError}
            onClose={closeDialogs}
            onSubmit={handleCreate}
          />
          <AgendaBlockDialog
            key={`blk-${blockDialogNonce}`}
            open={blockDialogOpen}
            timeZone={snapshot.timeZone}
            defaultDate={snapshot.date}
            resources={snapshot.resources}
            defaultResourceId={snapshot.resourceId}
            busy={mutating}
            submitError={dialogError}
            onClose={closeDialogs}
            onSubmit={handleCreate}
          />
        </>
      )}
    </div>
  );
}
