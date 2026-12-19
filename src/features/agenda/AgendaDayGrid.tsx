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

type AgendaDayGridProps = {
  date: string;
  timeZone: string;
  resources: AgendaResource[];
  reservations: AgendaReservation[];
  selectedId: string | null;
  startHour: number;
  endHour: number;
  writable: boolean;
  onSelect: (reservation: AgendaReservation) => void;
  onPickSlot: (slot: { resourceId: string; date: string; startTime: string }) => void;
};

const ROW_HEIGHT = 68;

function DayReservationCard({
  reservation,
  date,
  timeZone,
  selected,
  onSelect,
}: {
  reservation: AgendaReservation;
  date: string;
  timeZone: string;
  selected: boolean;
  onSelect: () => void;
}) {
  const isBlock = reservation.kind === "block";
  const tone = getReservationTone(reservation);
  const statusText = getReservationStatusText(reservation);
  const span = getReservationSpan(reservation, timeZone);
  const multiDay = getDayIndexForReservation(reservation, date, timeZone);
  const quoteRef = formatQuoteRef(reservation.quote_document_id);

  const dayRangeText = span.isMultiDay
    ? span.dates.length <= 2
      ? `${formatShortDay(span.startDate)} (${formatTimeHm(span.startMinutes)}–${formatTimeHm(span.endMinutes)}) e ${formatShortDay(span.endDate)} (${formatTimeHm(span.startMinutes)}–${formatTimeHm(span.endMinutes)})`
      : `${formatShortDay(span.startDate)} a ${formatShortDay(span.endDate)}`
    : `${formatTimeHm(span.startMinutes)}–${formatTimeHm(span.endMinutes)}`;

  const topMeta = isBlock
    ? `${dayRangeText} · BLOQUEIO`
    : quoteRef
      ? `${formatTimeHm(span.startMinutes)}–${formatTimeHm(span.endMinutes)} · ${quoteRef}`
      : `${formatTimeHm(span.startMinutes)}–${formatTimeHm(span.endMinutes)}`;

  const footerNote = isBlock
    ? "Bloqueia novas reservas concorrentes"
    : selected && reservation.status === "pending_confirmation"
      ? "Selecionado · Confirmação da recepção pendente"
      : reservation.quote_status === "approved"
        ? "Vinculado ao orçamento aprovado"
        : null;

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
        <span className="agenda-card-meta">{topMeta}</span>
        {!isBlock && (
          <span className="agenda-status-pill" data-tone={tone}>
            <span className="agenda-status-dot" aria-hidden="true" />
            {statusText}
          </span>
        )}
      </div>

      {multiDay.badge && (
        <div className="agenda-badges">
          <span className="agenda-multiday-badge">{multiDay.badge}</span>
        </div>
      )}

      <span className="agenda-card-title">
        {isBlock ? reservation.block_reason || "Bloqueio de box" : formatVehicleTitle(reservation)}
      </span>

      {!isBlock && reservation.contact_name && (
        <span className="agenda-card-client">{reservation.contact_name}</span>
      )}

      {!isBlock && reservation.service_name && (
        <span className="agenda-card-service">{reservation.service_name}</span>
      )}

      {!isBlock && span.isMultiDay && (
        <span className="agenda-card-desc">{dayRangeText}</span>
      )}

      {!isBlock && reservation.service_description && (
        <span className="agenda-card-desc">{reservation.service_description}</span>
      )}

      {footerNote && <span className="agenda-card-footer">{footerNote}</span>}
    </button>
  );
}

type PlacedDayEvent = {
  item: AgendaReservation;
  clippedStart: number;
  effectiveEnd: number;
  lane: number;
  laneCount: number;
};

function layoutBoxDayEvents(
  items: AgendaReservation[],
  date: string,
  timeZone: string,
  gridStartMinutes: number,
  gridEndMinutes: number,
): PlacedDayEvent[] {
  const prepared = items
    .map(item => {
      const span = getReservationSpan(item, timeZone);
      const clippedStart =
        span.startDate < date ? gridStartMinutes : Math.max(gridStartMinutes, span.startMinutes);
      const clippedEnd =
        span.endDate > date ? gridEndMinutes : Math.min(gridEndMinutes, span.endMinutes);
      const effectiveEnd = Math.max(clippedStart + 45, clippedEnd);
      return { item, clippedStart, effectiveEnd };
    })
    .sort((a, b) => a.clippedStart - b.clippedStart || b.effectiveEnd - a.effectiveEnd);

  const laneEnds: number[] = [];
  const placed: Array<Omit<PlacedDayEvent, "laneCount">> = [];

  for (const entry of prepared) {
    let assigned = laneEnds.findIndex(endMin => endMin <= entry.clippedStart);
    if (assigned === -1) {
      assigned = laneEnds.length;
      laneEnds.push(entry.effectiveEnd);
    } else {
      laneEnds[assigned] = entry.effectiveEnd;
    }
    placed.push({ ...entry, lane: assigned });
  }

  return placed.map(entry => {
    const overlapping = placed.filter(
      other => other.clippedStart < entry.effectiveEnd && other.effectiveEnd > entry.clippedStart,
    );
    const maxLane = overlapping.reduce((max, other) => Math.max(max, other.lane), entry.lane);
    return { ...entry, laneCount: maxLane + 1 };
  });
}

export function AgendaDayGrid({
  date,
  timeZone,
  resources,
  reservations,
  selectedId,
  startHour,
  endHour,
  writable,
  onSelect,
  onPickSlot,
}: AgendaDayGridProps) {
  if (!resources.length) {
    return (
      <section className="agenda-board" aria-label="Grade diária por box">
        <div className="agenda-empty-board">
          <h2>Nenhum box ativo neste estúdio</h2>
          <p>Cadastre ou ative ao menos um box em Configurações para organizar as reservas na agenda.</p>
        </div>
      </section>
    );
  }

  const hours = Array.from({ length: Math.max(1, endHour - startHour) }, (_, index) => startHour + index);
  const totalGridMinutes = hours.length * 60;
  const gridStartMinutes = startHour * 60;
  const gridEndMinutes = endHour * 60;

  const dayReservations = reservations
    .filter(item => doesReservationCoverDay(item, date, timeZone))
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));

  const gridStyle = {
    "--agenda-box-count": resources.length,
    "--agenda-row-height": `${ROW_HEIGHT}px`,
  } as CSSProperties;

  return (
    <section className="agenda-board" aria-label="Grade diária por box">
      {/* Desktop / Tablet time × box grid */}
      <div className="agenda-board-desktop agenda-board-scroll">
        <div className="agenda-day-grid" style={gridStyle}>
          <div className="agenda-day-header">
            <div className="agenda-time-heading">
              HORA
            </div>
            {resources.map(box => (
              <div key={box.id} className="agenda-box-heading">
                <strong>{box.name}</strong>
                {box.description && <span>· {box.description}</span>}
              </div>
            ))}
          </div>

          <div className="agenda-day-body">
            <div className="agenda-time-axis" aria-hidden="true">
              {hours.map(hour => (
                <div key={hour} className="agenda-time-tick">
                  {`${String(hour).padStart(2, "0")}:00`}
                </div>
              ))}
            </div>

            {resources.map(box => {
              const boxItems = dayReservations.filter(item => item.resource_id === box.id);
              return (
                <div key={box.id} className="agenda-box-column" role="group" aria-label={box.name}>
                  {hours.map(hour => {
                    const startTime = `${String(hour).padStart(2, "0")}:00`;
                    return (
                      <button
                        key={hour}
                        type="button"
                        className="agenda-slot-cell"
                        data-readonly={!writable || undefined}
                        disabled={!writable}
                        aria-label={
                          writable
                            ? `Reservar ${box.name} em ${formatShortDay(date)} às ${startTime}`
                            : `${box.name} às ${startTime}`
                        }
                        onClick={() => {
                          if (writable) onPickSlot({ resourceId: box.id, date, startTime });
                        }}
                      >
                        {writable ? `+ ${startTime}` : ""}
                      </button>
                    );
                  })}

                  <div className="agenda-box-events">
                    {layoutBoxDayEvents(boxItems, date, timeZone, gridStartMinutes, gridEndMinutes).map(
                      ({ item, clippedStart, effectiveEnd, lane, laneCount }) => {
                        const topPx =
                          ((clippedStart - gridStartMinutes) / totalGridMinutes) * (hours.length * ROW_HEIGHT) + 3;
                        const heightPx = Math.max(
                          62,
                          ((effectiveEnd - clippedStart) / totalGridMinutes) * (hours.length * ROW_HEIGHT) - 6,
                        );
                        const widthPct = 100 / laneCount;
                        const leftPct = lane * widthPct;

                        return (
                          <div
                            key={item.id}
                            className="agenda-day-event-slot"
                            style={{
                              top: `${topPx}px`,
                              height: `${heightPx}px`,
                              left: laneCount > 1 ? `calc(${leftPct}% + 4px)` : "6px",
                              right: laneCount > 1 ? undefined : "6px",
                              width: laneCount > 1 ? `calc(${widthPct}% - 8px)` : undefined,
                            }}
                          >
                            <DayReservationCard
                              reservation={item}
                              date={date}
                              timeZone={timeZone}
                              selected={selectedId === item.id}
                              onSelect={() => onSelect(item)}
                            />
                          </div>
                        );
                      },
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Mobile 390px grouped vertical list by Box — zero horizontal overflow */}
      <div className="agenda-mobile-list">
        {resources.map(box => {
          const boxItems = dayReservations.filter(item => item.resource_id === box.id);
          return (
            <section key={box.id} className="agenda-mobile-group" aria-label={box.name}>
              <div className="agenda-mobile-group-header">
                <div>
                  <h2>{box.name}</h2>
                  {box.description && <span>{box.description}</span>}
                </div>
                <span>
                  {boxItems.length} {boxItems.length === 1 ? "item" : "itens"}
                </span>
              </div>

              {boxItems.length > 0 ? (
                <div className="agenda-mobile-cards">
                  {boxItems.map(item => (
                    <DayReservationCard
                      key={item.id}
                      reservation={item}
                      date={date}
                      timeZone={timeZone}
                      selected={selectedId === item.id}
                      onSelect={() => onSelect(item)}
                    />
                  ))}
                </div>
              ) : (
                <p className="agenda-week-empty">Nenhum horário reservado neste box hoje.</p>
              )}

              {writable && (
                <button
                  type="button"
                  className="agenda-mobile-add"
                  onClick={() => onPickSlot({ resourceId: box.id, date, startTime: `${String(startHour).padStart(2, "0")}:00` })}
                >
                  <Plus size={14} aria-hidden="true" style={{ display: "inline", marginRight: 6, verticalAlign: "-2px" }} />
                  Reservar no {box.name}
                </button>
              )}
            </section>
          );
        })}
      </div>
    </section>
  );
}
