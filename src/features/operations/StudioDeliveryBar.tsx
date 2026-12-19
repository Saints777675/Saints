"use client";

import { useId, useRef, useState, type FormEvent, type RefObject } from "react";
import { Calendar, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/controls";
import {
  advanceAttendanceSchema,
  formatYmdPtBr,
  suggestNextMaintenanceDate,
  suggestNextMaintenanceDays,
  type AdvanceAttendanceResult,
  type StudioTodayEntry,
} from "./studio-today-contract";

type DeliveryFormProps = {
  organizationId: string;
  entry: StudioTodayEntry;
  todayDate: string;
  onDelivered: (result: AdvanceAttendanceResult, entry: StudioTodayEntry) => void;
};

function DeliveryForm({ organizationId, entry, todayDate, onDelivered }: DeliveryFormProps) {
  const attendance = entry.attendance!;
  const suggestedDays = suggestNextMaintenanceDays(entry.service_name);
  const suggestedDate = suggestNextMaintenanceDate(entry.service_name, todayDate);

  const [nextMaintenanceOn, setNextMaintenanceOn] = useState(suggestedDate);
  const [skipMaintenance, setSkipMaintenance] = useState(false);
  const [skipReason, setSkipReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const dateId = useId();
  const reasonId = useId();
  const dateInputRef = useRef<HTMLInputElement | null>(null);
  const reasonInputRef = useRef<HTMLTextAreaElement | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError("");

    const candidate = {
      expected_revision: attendance.revision,
      next_stage: "delivered" as const,
      next_maintenance_on: skipMaintenance ? null : nextMaintenanceOn.trim() || null,
      skip_maintenance_reason: skipMaintenance ? skipReason.trim() : null,
    };

    const checked = advanceAttendanceSchema.safeParse(candidate);
    if (!checked.success) {
      const message =
        checked.error.issues[0]?.message ??
        "Informe a data da próxima manutenção ou registre uma justificativa explícita.";
      setError(message);
      if (skipMaintenance) {
        reasonInputRef.current?.focus();
      } else {
        dateInputRef.current?.focus();
      }
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(
        `/api/v1/organizations/${organizationId}/today/${attendance.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify(checked.data),
        },
      );
      const payload = (await response.json().catch(() => ({}))) as {
        data?: AdvanceAttendanceResult;
        error?: { code?: string; message?: string };
      };
      if (!response.ok || !payload.data) {
        const message =
          payload.error?.message ??
          (response.status === 422
            ? "Informe a data da próxima manutenção ou registre uma justificativa explícita."
            : response.status === 409
              ? "Este atendimento foi alterado. Atualize a tela antes de tentar novamente."
              : "Não foi possível concluir a entrega. Tente novamente.");
        setError(message);
        return;
      }
      onDelivered(payload.data, entry);
    } catch {
      setError("Não foi possível concluir a entrega. Verifique sua conexão e tente novamente.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="today-delivery-form" onSubmit={handleSubmit} noValidate>
      <div className="today-delivery-row">
        <div className="today-delivery-date-field">
          <label htmlFor={dateId}>
            <Calendar size={15} aria-hidden="true" />
            <span>Próxima manutenção</span>
            <span className="today-suggestion-hint">
              (sugestão: {suggestedDays} dias · {formatYmdPtBr(suggestedDate)})
            </span>
          </label>
          <input
            ref={dateInputRef}
            id={dateId}
            name="next_maintenance_on"
            type="date"
            value={nextMaintenanceOn}
            onChange={event => {
              setNextMaintenanceOn(event.target.value);
              if (error) setError("");
            }}
            disabled={skipMaintenance || submitting}
            aria-invalid={Boolean(error && !skipMaintenance && !nextMaintenanceOn.trim())}
          />
        </div>
        <Button type="submit" variant="primary" disabled={submitting}>
          <CheckCircle2 size={16} aria-hidden="true" />
          {submitting ? "Concluindo entrega…" : "Concluir entrega e salvar retorno manual"}
        </Button>
      </div>

      <div className="today-delivery-skip">
        <label className="checkbox">
          <input
            type="checkbox"
            checked={skipMaintenance}
            disabled={submitting}
            onChange={event => {
              const checked = event.target.checked;
              setSkipMaintenance(checked);
              setError("");
              if (!checked && !nextMaintenanceOn) {
                setNextMaintenanceOn(suggestedDate);
              }
            }}
          />
          <span>Sem próxima manutenção prevista</span>
        </label>

        {skipMaintenance && (
          <div className="today-delivery-reason">
            <label htmlFor={reasonId}>Justificativa explícita</label>
            <textarea
              ref={reasonInputRef}
              id={reasonId}
              name="skip_maintenance_reason"
              value={skipReason}
              onChange={event => {
                setSkipReason(event.target.value);
                if (error) setError("");
              }}
              maxLength={400}
              disabled={submitting}
              placeholder="Ex.: Cliente informou que vai vender o veículo ou optou por não programar retorno."
              aria-invalid={Boolean(error && skipMaintenance && !skipReason.trim())}
            />
          </div>
        )}
      </div>

      {error && (
        <p role="alert" className="today-banner">
          {error}
        </p>
      )}
    </form>
  );
}

type StudioDeliveryBarProps = {
  organizationId: string;
  readyEntries: StudioTodayEntry[];
  selectedAttendanceId: string | null;
  onSelectAttendance: (attendanceId: string) => void;
  todayDate: string;
  canWrite: boolean;
  onDelivered: (result: AdvanceAttendanceResult, entry: StudioTodayEntry) => void;
  barRef?: RefObject<HTMLElement | null>;
};

export function StudioDeliveryBar({
  organizationId,
  readyEntries,
  selectedAttendanceId,
  onSelectAttendance,
  todayDate,
  canWrite,
  onDelivered,
  barRef,
}: StudioDeliveryBarProps) {
  const headingId = useId();

  if (!canWrite || readyEntries.length === 0) return null;

  const activeEntry =
    readyEntries.find(item => item.attendance?.id === selectedAttendanceId) ?? readyEntries[0];
  if (!activeEntry?.attendance) return null;

  const vehicleLabel = `${activeEntry.vehicle_brand} ${activeEntry.vehicle_model}`.trim();

  return (
    <section
      ref={barRef}
      tabIndex={-1}
      className="today-delivery-bar"
      aria-labelledby={headingId}
    >
      <div className="today-delivery-header">
        <h2 id={headingId}>
          Registrar entrega e próxima manutenção — {vehicleLabel} ({activeEntry.vehicle_plate})
        </h2>
        {readyEntries.length > 1 && (
          <div className="today-delivery-switcher" role="group" aria-label="Veículos prontos para entrega">
            {readyEntries.map(item => {
              const id = item.attendance?.id;
              if (!id) return null;
              const selected = id === activeEntry.attendance?.id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelectAttendance(id)}
                >
                  {item.vehicle_brand} {item.vehicle_model} · {item.vehicle_plate}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <DeliveryForm
        key={activeEntry.attendance.id}
        organizationId={organizationId}
        entry={activeEntry}
        todayDate={todayDate}
        onDelivered={onDelivered}
      />
    </section>
  );
}
