"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/controls";
import { createBlockSchema, type AgendaResource, type CreateReservationInput } from "./agenda-contract";
import { buildIsoInTimeZone } from "./AgendaDetailPanel";

type AgendaBlockDialogProps = {
  open: boolean;
  timeZone: string;
  defaultDate: string;
  resources: AgendaResource[];
  defaultResourceId?: string | null;
  busy: boolean;
  submitError: string;
  onClose: (saved?: boolean) => void;
  onSubmit: (payload: CreateReservationInput) => Promise<boolean>;
};

export function AgendaBlockDialog({
  open,
  timeZone,
  defaultDate,
  resources,
  defaultResourceId,
  busy,
  submitError,
  onClose,
  onSubmit,
}: AgendaBlockDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const firstInputRef = useRef<HTMLSelectElement>(null);
  const alertRef = useRef<HTMLParagraphElement>(null);
  const titleId = useId();

  const [resourceId, setResourceId] = useState(() => defaultResourceId || resources[0]?.id || "");
  const [startDate, setStartDate] = useState(() => defaultDate);
  const [startTime, setStartTime] = useState("14:00");
  const [endDate, setEndDate] = useState(() => defaultDate);
  const [endTime, setEndTime] = useState("17:00");
  const [blockReason, setBlockReason] = useState("");
  const [operationalNotes, setOperationalNotes] = useState("");
  const [localError, setLocalError] = useState("");
  const [invalidFields, setInvalidFields] = useState<Set<string>>(new Set());

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open) {
      if (!el.open) el.showModal();
      requestAnimationFrame(() => firstInputRef.current?.focus());
    } else if (el.open) {
      el.close();
    }
  }, [open]);

  useEffect(() => {
    if (submitError) {
      requestAnimationFrame(() => alertRef.current?.focus());
    }
  }, [submitError]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const startsAt = buildIsoInTimeZone(startDate, startTime, timeZone);
    const endsAt = buildIsoInTimeZone(endDate, endTime, timeZone);

    const parsed = createBlockSchema.safeParse({
      kind: "block",
      resource_id: resourceId,
      starts_at: startsAt,
      ends_at: endsAt,
      block_reason: blockReason,
      operational_notes: operationalNotes,
    });

    if (!parsed.success) {
      const fields = new Set<string>();
      for (const issue of parsed.error.issues) {
        if (issue.path[0]) fields.add(String(issue.path[0]));
      }
      setInvalidFields(fields);
      setLocalError(parsed.error.issues[0]?.message ?? "Confira os campos obrigatórios do bloqueio.");
      requestAnimationFrame(() => alertRef.current?.focus());
      return;
    }

    setInvalidFields(new Set());
    setLocalError("");
    const ok = await onSubmit(parsed.data);
    if (ok) onClose(true);
  }

  const displayedError = localError || submitError;

  return (
    <dialog
      ref={dialogRef}
      className="agenda-dialog"
      aria-labelledby={titleId}
      onClose={() => {
        if (open) onClose();
      }}
    >
      <div className="agenda-dialog-header">
        <div>
          <h2 id={titleId}>Bloquear horário no box</h2>
          <p>Reserve uma janela de manutenção, treinamento ou limpeza para impedir novas reservas nesse período.</p>
        </div>
        <Button variant="secondary" aria-label="Fechar janela de bloqueio" className="workspace-tool" onClick={()=>onClose()}>
          <X size={17} aria-hidden="true" />
        </Button>
      </div>

      <form className="agenda-dialog-form" onSubmit={event => void handleSubmit(event)} noValidate>
        <div className="agenda-field">
          <label htmlFor="block-box">Box</label>
          <select
            ref={firstInputRef}
            id="block-box"
            required
            value={resourceId}
            aria-invalid={invalidFields.has("resource_id") || undefined}
            disabled={busy || !resources.length}
            onChange={event => setResourceId(event.target.value)}
          >
            <option value="">Selecione um box ativo</option>
            {resources.map(box => (
              <option key={box.id} value={box.id}>
                {box.name}
                {box.description ? ` · ${box.description}` : ""}
              </option>
            ))}
          </select>
        </div>

        <div className="agenda-form-row">
          <div className="agenda-field">
            <label htmlFor="block-start-date">Data de início</label>
            <input
              id="block-start-date"
              type="date"
              required
              value={startDate}
              aria-invalid={invalidFields.has("starts_at") || undefined}
              disabled={busy}
              onChange={event => {
                const next = event.target.value;
                setStartDate(next);
                if (endDate < next) setEndDate(next);
              }}
            />
          </div>
          <div className="agenda-field">
            <label htmlFor="block-start-time">Hora de início</label>
            <input
              id="block-start-time"
              type="time"
              required
              value={startTime}
              aria-invalid={invalidFields.has("starts_at") || undefined}
              disabled={busy}
              onChange={event => setStartTime(event.target.value)}
            />
          </div>
        </div>

        <div className="agenda-form-row">
          <div className="agenda-field">
            <label htmlFor="block-end-date">Data de término</label>
            <input
              id="block-end-date"
              type="date"
              required
              min={startDate}
              value={endDate}
              aria-invalid={invalidFields.has("ends_at") || undefined}
              disabled={busy}
              onChange={event => setEndDate(event.target.value)}
            />
          </div>
          <div className="agenda-field">
            <label htmlFor="block-end-time">Hora de término</label>
            <input
              id="block-end-time"
              type="time"
              required
              value={endTime}
              aria-invalid={invalidFields.has("ends_at") || undefined}
              disabled={busy}
              onChange={event => setEndTime(event.target.value)}
            />
          </div>
        </div>

        <div className="agenda-field">
          <label htmlFor="block-reason">Motivo do bloqueio</label>
          <input
            id="block-reason"
            type="text"
            required
            maxLength={400}
            value={blockReason}
            aria-invalid={invalidFields.has("block_reason") || undefined}
            disabled={busy}
            placeholder="Ex.: Manutenção de iluminação do Box 1"
            onChange={event => setBlockReason(event.target.value)}
          />
        </div>

        <div className="agenda-field">
          <label htmlFor="block-notes">Observações operacionais (opcional)</label>
          <textarea
            id="block-notes"
            maxLength={1200}
            value={operationalNotes}
            disabled={busy}
            placeholder="Ex.: eletricista confirmado para troca das luminárias."
            onChange={event => setOperationalNotes(event.target.value)}
          />
        </div>

        {displayedError && (
          <p ref={alertRef} tabIndex={-1} role="alert" className="agenda-field-error">
            {displayedError}
          </p>
        )}

        <div className="agenda-dialog-footer">
          <Button variant="secondary" disabled={busy} onClick={()=>onClose()}>
            Cancelar
          </Button>
          <Button type="submit" disabled={busy || !resources.length}>
            {busy ? "Bloqueando…" : "Bloquear horário"}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
