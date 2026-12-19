"use client";

import type { CSSProperties } from "react";
import { Plus } from "lucide-react";
import type { AgendaReservation, AgendaResource } from "./agenda-contract";
import {
  doesReservationCoverDay,
  formatQuoteRef,
  formatShortDay,
  formatTimeHm,
  formatVehicleTitle,
  getDayIndexForReservation,
  getReservationSpan,
  getReservationStatusText,
  getReservationTone,
} from "./AgendaDetailPanel";

type AgendaWeekGridProps = {
  days: string[];
  todayDate: string;
  timeZone: string;
  resources: AgendaResource[];
  selectedResourceId: string | null;
  reservations: AgendaReservation[];
  selectedId: string | null;
  startHour: number;
  writable: boolean;
  onSelect: (reservation: AgendaReservation) => void;
  onPickSlot: (slot: { resourceId: string; date: string; startTime: string }) => void;
};

const WEEKDAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"] as const;

function getWeekdayLabel(dateStr: string): { short: string; dayNum: string } {
  const anchor = new Date(`${dateStr}T12:00:00Z`);
  return {
    short: WEEKDAY_SHORT[anchor.getUTCDay()],
    dayNum: formatShortDay(dateStr),
  };
}

function WeekReservationCard({
  reservation,
  day,
  timeZone,
  selected,
  onSelect,
}: {
  reservation: AgendaReservation;
  day: string;
  timeZone: string;
  selected: boolean;
  onSelect: () => void;
}) {
  const isBlock = reservation.kind === "block";
  const tone = getReservationTone(reservation);
  const statusText = getReservationStatusText(reservation);
  const span = getReservationSpan(reservation, timeZone);
  const multiDay = getDayIndexForReservation(reservation, day, timeZone);
  const quoteRef = formatQuoteRef(reservation.quote_document_id);

  const timeRange = span.isMultiDay
    ? `${formatTimeHm(span.startMinutes)}–${formatTimeHm(span.endMinutes)}`
    : `${formatTimeHm(span.startMinutes)}–${formatTimeHm(span.endMinutes)}`;

  return (
    <button
      type="button"
      className="agenda-card"
      data-kind={reservation.kind}
      data-tone={tone}
      aria-pressed={selected}
      onClick={onSelect}
    >
      <div className="agenda-card-top">
        <span className="agenda-card-meta">
          {timeRange}
          {!isBlock && quoteRef ? ` · ${quoteRef}` : isBlock ? " · BLOQUEIO" : ""}
        </span>
      </div>

      <div className="agenda-badges">
        <span className="agenda-box-badge">{reservation.resource_name}</span>
        <span className="agenda-status-pill" data-tone={tone}>
          <span className="agenda-status-dot" aria-hidden="true" />
          {statusText}
        </span>
        {multiDay.badge && (
          <span className="agenda-multiday-badge">
            Dia {multiDay.dayIndex}/{multiDay.totalDays}
          </span>
        )}
      </div>

      <span className="agenda-card-title">
        {isBlock ? reservation.block_reason || "Bloqueio de box" : formatVehicleTitle(reservation)}
      </span>

      {!isBlock && reservation.contact_name && (
        <span className="agenda-card-client">{reservation.contact_name}</span>
      )}

      {!isBlock && reservation.service_name && (
        <span className="agenda-card-service">{reservation.service_name}</span>
      )}

      {!isBlock && reservation.service_description && (
        <span className="agenda-card-desc">{reservation.service_description}</span>
      )}
    </button>
  );
}

export function AgendaWeekGrid({
  days,
  todayDate,
  timeZone,
  resources,
  selectedResourceId,
  reservations,
  selectedId,
  startHour,
  writable,
  onSelect,
  onPickSlot,
}: AgendaWeekGridProps) {
  if (!resources.length) {
    return (
      <section className="agenda-board" aria-label="Grade semanal">
        <div className="agenda-empty-board">
          <h2>Nenhum box ativo neste estúdio</h2>
          <p>Cadastre ou ative ao menos um box em Configurações para visualizar a semana completa.</p>
        </div>
      </section>
    );
  }

  const defaultBoxId = selectedResourceId ?? resources[0].id;
  const defaultStartTime = `${String(startHour).padStart(2, "0")}:00`;
  const filteredReservations = selectedResourceId
    ? reservations.filter(item => item.resource_id === selectedResourceId)
    : reservations;

  const gridStyle = { "--agenda-week-days": days.length } as CSSProperties;

  return (
    <section className="agenda-board" aria-label="Visão semanal completa da agenda">
      {/* Desktop / Tablet full week columns */}
      <div className="agenda-board-desktop agenda-board-scroll">
        <div className="agenda-week-grid" style={gridStyle}>
          {days.map(day => {
            const label = getWeekdayLabel(day);
            const isToday = day === todayDate;
            const items = filteredReservations
              .filter(item => doesReservationCoverDay(item, day, timeZone))
              .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));

            return (
              <section
                key={day}
                className="agenda-week-col"
                data-today={isToday || undefined}
                aria-label={`${label.short} ${label.dayNum}`}
              >
                <div className="agenda-week-col-header">
                  <div className="agenda-week-day-title">
                    <span className="agenda-week-day-name">
                      {label.short}
                      {isToday ? " · Hoje" : ""}
                    </span>
                    <span className="agenda-week-day-num">{label.dayNum}</span>
                  </div>
                  <span className="agenda-week-count">{items.length}</span>
                </div>

                <div className="agenda-week-items">
                  {items.length > 0 ? (
                    items.map(item => (
                      <WeekReservationCard
                        key={`${day}-${item.id}`}
                        reservation={item}
                        day={day}
                        timeZone={timeZone}
                        selected={selectedId === item.id}
                        onSelect={() => onSelect(item)}
                      />
                    ))
                  ) : (
                    <p className="agenda-week-empty">Sem agendamentos neste dia.</p>
                  )}

                  {writable && (
                    <button
                      type="button"
                      className="agenda-week-slot-btn"
                      onClick={() =>
                        onPickSlot({
                          resourceId: defaultBoxId,
                          date: day,
                          startTime: defaultStartTime,
                        })
                      }
                    >
                      <Plus size={13} aria-hidden="true" style={{ display: "inline", marginRight: 4, verticalAlign: "-2px" }} />
                      Reservar em {label.dayNum}
                    </button>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>

      {/* Mobile 390px grouped vertical list by Day */}
      <div className="agenda-mobile-list">
        {days.map(day => {
          const label = getWeekdayLabel(day);
          const isToday = day === todayDate;
          const items = filteredReservations
            .filter(item => doesReservationCoverDay(item, day, timeZone))
            .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));

          return (
            <section key={day} className="agenda-mobile-group" aria-label={`${label.short} ${label.dayNum}`}>
              <div className="agenda-mobile-group-header">
                <div>
                  <h2>
                    {label.short} · {label.dayNum}
                    {isToday ? " (Hoje)" : ""}
                  </h2>
                </div>
                <span>
                  {items.length} {items.length === 1 ? "item" : "itens"}
                </span>
              </div>

              {items.length > 0 ? (
                <div className="agenda-mobile-cards">
                  {items.map(item => (
                    <WeekReservationCard
                      key={`mobile-${day}-${item.id}`}
                      reservation={item}
                      day={day}
                      timeZone={timeZone}
                      selected={selectedId === item.id}
                      onSelect={() => onSelect(item)}
                    />
                  ))}
                </div>
              ) : (
                <p className="agenda-week-empty">Nenhum horário ocupado neste dia.</p>
              )}

              {writable && (
                <button
                  type="button"
                  className="agenda-mobile-add"
                  onClick={() =>
                    onPickSlot({
                      resourceId: defaultBoxId,
                      date: day,
                      startTime: defaultStartTime,
                    })
                  }
                >
                  <Plus size={14} aria-hidden="true" style={{ display: "inline", marginRight: 6, verticalAlign: "-2px" }} />
                  Reservar em {label.dayNum}
                </button>
              )}
            </section>
          );
        })}
      </div>
    </section>
  );
}
