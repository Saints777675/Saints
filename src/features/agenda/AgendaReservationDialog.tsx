"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/controls";
import { addCalendarDays } from "@/features/crm/follow-ups";
import {
  computeReservationEndIso,
  createBookingSchema,
  type AgendaFormOptions,
  type AgendaQuotePrefill,
  type CreateReservationInput,
} from "./agenda-contract";
import { buildIsoInTimeZone, formatTimeHm, getDatePartsInTimeZone } from "./AgendaDetailPanel";

export type ReservationDialogSlot = {
  resourceId?: string;
  date?: string;
  startTime?: string;
};

type AgendaReservationDialogProps = {
  open: boolean;
  timeZone: string;
  defaultDate: string;
  options: AgendaFormOptions;
  slot?: ReservationDialogSlot | null;
  prefillQuote?: AgendaQuotePrefill | null;
  busy: boolean;
  submitError: string;
  onClose: (saved?: boolean) => void;
  onSubmit: (payload: CreateReservationInput) => Promise<boolean>;
};

function computeDefaultEnd(
  startDate: string,
  startTime: string,
  durationValue: number | null | undefined,
  durationUnit: "hours" | "days" | null | undefined,
  timeZone: string,
): { endDate: string; endTime: string } {
  if (!startDate || !startTime) return { endDate: startDate, endTime: "10:00" };
  if (durationValue && durationUnit === "days") {
    const wholeDays = Math.max(1, Math.ceil(durationValue));
    const endDate = addCalendarDays(startDate, wholeDays - 1);
    return { endDate, endTime: "18:00" };
  }
  const hours = durationValue && durationValue > 0 ? durationValue : 2;
  const startIso = buildIsoInTimeZone(startDate, startTime, timeZone);
  if (!startIso) return { endDate: startDate, endTime: "10:00" };
  const endIso = computeReservationEndIso(startIso, hours, "hours");
  const endParts = getDatePartsInTimeZone(endIso, timeZone);
  return { endDate: endParts.date, endTime: formatTimeHm(endParts.totalMinutes) };
}

export function AgendaReservationDialog({
  open,
  timeZone,
  defaultDate,
  options,
  slot,
  prefillQuote,
  busy,
  submitError,
  onClose,
  onSubmit,
}: AgendaReservationDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const firstInputRef = useRef<HTMLSelectElement>(null);
  const alertRef = useRef<HTMLParagraphElement>(null);
  const titleId = useId();

  const initialValues = (() => {
    const initialStartDate = slot?.date || defaultDate;
    const initialStartTime = slot?.startTime || "08:00";
    const initialBox = slot?.resourceId || options.resources[0]?.id || "";
    if (prefillQuote) {
      const matchedService = options.services.find(s => s.id === prefillQuote.service_id);
      const durVal = prefillQuote.service_duration_value ?? matchedService?.duration_value ?? 2;
      const durUnit = prefillQuote.service_duration_unit ?? matchedService?.duration_unit ?? "hours";
      const computed = computeDefaultEnd(initialStartDate, initialStartTime, durVal, durUnit, timeZone);
      return {
        quoteId: prefillQuote.quote_document_id,
        resourceId: initialBox,
        contactId: prefillQuote.contact_id,
        assetId: prefillQuote.asset_id,
        serviceId: prefillQuote.service_id || options.services[0]?.id || "",
        startDate: initialStartDate,
        startTime: initialStartTime,
        endDate: computed.endDate,
        endTime: computed.endTime,
        serviceDescription: prefillQuote.service_description || prefillQuote.quote_title || "",
      };
    }
    const defaultService = options.services[0];
    const computed = computeDefaultEnd(
      initialStartDate,
      initialStartTime,
      defaultService?.duration_value ?? 2,
      defaultService?.duration_unit ?? "hours",
      timeZone,
    );
    return {
      quoteId: "",
      resourceId: initialBox,
      contactId: "",
      assetId: "",
      serviceId: defaultService?.id || "",
      startDate: initialStartDate,
      startTime: initialStartTime,
      endDate: computed.endDate,
      endTime: computed.endTime,
      serviceDescription: "",
    };
  })();

  const [quoteId, setQuoteId] = useState(initialValues.quoteId);
  const [resourceId, setResourceId] = useState(initialValues.resourceId);
  const [contactId, setContactId] = useState(initialValues.contactId);
  const [assetId, setAssetId] = useState(initialValues.assetId);
  const [serviceId, setServiceId] = useState(initialValues.serviceId);
  const [startDate, setStartDate] = useState(initialValues.startDate);
  const [startTime, setStartTime] = useState(initialValues.startTime);
  const [endDate, setEndDate] = useState(initialValues.endDate);
  const [endTime, setEndTime] = useState(initialValues.endTime);
  const [initialStatus, setInitialStatus] = useState<"pending_confirmation" | "confirmed">("pending_confirmation");
  const [serviceDescription, setServiceDescription] = useState(initialValues.serviceDescription);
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

  const contactsWithPrefill = (() => {
    if (!prefillQuote || options.contacts.some(c => c.id === prefillQuote.contact_id)) {
      return options.contacts;
    }
    return [
      {
        id: prefillQuote.contact_id,
        name: prefillQuote.contact_name,
        phone: prefillQuote.contact_phone,
        assets: [
          {
            id: prefillQuote.asset_id,
            contact_id: prefillQuote.contact_id,
            brand: prefillQuote.vehicle_brand,
            model: prefillQuote.vehicle_model,
            identifier: prefillQuote.vehicle_plate,
          },
        ],
      },
      ...options.contacts,
    ];
  })();

  const selectedContact = contactsWithPrefill.find(c => c.id === contactId);
  const availableAssets = (() => {
    const list = selectedContact?.assets ?? [];
    if (
      prefillQuote &&
      contactId === prefillQuote.contact_id &&
      !list.some(a => a.id === prefillQuote.asset_id)
    ) {
      return [
        {
          id: prefillQuote.asset_id,
          contact_id: prefillQuote.contact_id,
          brand: prefillQuote.vehicle_brand,
          model: prefillQuote.vehicle_model,
          identifier: prefillQuote.vehicle_plate,
        },
        ...list,
      ];
    }
    return list;
  })();

  function applyApprovedQuote(nextQuoteId: string) {
    setQuoteId(nextQuoteId);
    if (!nextQuoteId) return;
    const match = options.approvedQuotes.find(q => q.id === nextQuoteId);
    if (!match) return;
    setContactId(match.contact_id);
    setAssetId(match.asset_id);
    if (match.primary_service_id) {
      setServiceId(match.primary_service_id);
      const svc = options.services.find(s => s.id === match.primary_service_id);
      if (svc) {
        const computed = computeDefaultEnd(startDate, startTime, svc.duration_value, svc.duration_unit, timeZone);
        setEndDate(computed.endDate);
        setEndTime(computed.endTime);
      }
    }
    if (match.suggested_description) {
      setServiceDescription(match.suggested_description);
    }
  }

  function handleServiceChange(nextServiceId: string) {
    setServiceId(nextServiceId);
    const svc = options.services.find(s => s.id === nextServiceId);
    if (svc) {
      const computed = computeDefaultEnd(startDate, startTime, svc.duration_value, svc.duration_unit, timeZone);
      setEndDate(computed.endDate);
      setEndTime(computed.endTime);
    }
  }

  function handleStartChange(nextDate: string, nextTime: string) {
    setStartDate(nextDate);
    setStartTime(nextTime);
    const svc = options.services.find(s => s.id === serviceId);
    const computed = computeDefaultEnd(
      nextDate,
      nextTime,
      svc?.duration_value ?? 2,
      svc?.duration_unit ?? "hours",
      timeZone,
    );
    setEndDate(computed.endDate);
    setEndTime(computed.endTime);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const startsAt = buildIsoInTimeZone(startDate, startTime, timeZone);
    const endsAt = buildIsoInTimeZone(endDate, endTime, timeZone);

    const parsed = createBookingSchema.safeParse({
      kind: "reservation",
      resource_id: resourceId,
      starts_at: startsAt,
      ends_at: endsAt,
      contact_id: contactId,
      asset_id: assetId,
      service_id: serviceId,
      quote_document_id: quoteId || null,
      service_description: serviceDescription,
      operational_notes: operationalNotes,
      initial_status: initialStatus,
    });

    if (!parsed.success) {
      const fields = new Set<string>();
      for (const issue of parsed.error.issues) {
        if (issue.path[0]) fields.add(String(issue.path[0]));
      }
      setInvalidFields(fields);
      setLocalError(parsed.error.issues[0]?.message ?? "Confira os campos obrigatórios da reserva.");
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
          <h2 id={titleId}>Nova reserva no box</h2>
          <p>Vincule um orçamento aprovado ou monte uma reserva direta com proteção contra conflito de horários.</p>
        </div>
        <Button variant="secondary" aria-label="Fechar janela de nova reserva" className="workspace-tool" onClick={()=>onClose()}>
          <X size={17} aria-hidden="true" />
        </Button>
      </div>

      {prefillQuote && quoteId === prefillQuote.quote_document_id && (
        <div className="agenda-quote-summary" role="status">
          <strong>Orçamento aprovado vinculado</strong>
          <span>
            {prefillQuote.quote_title} · {prefillQuote.contact_name} ({prefillQuote.vehicle_brand}{" "}
            {prefillQuote.vehicle_model} · {prefillQuote.vehicle_plate})
          </span>
        </div>
      )}

      <form className="agenda-dialog-form" onSubmit={event => void handleSubmit(event)} noValidate>
        {options.approvedQuotes.length > 0 && (
          <div className="agenda-field">
            <label htmlFor="res-quote">Orçamento aprovado (opcional)</label>
            <select
              ref={firstInputRef}
              id="res-quote"
              value={quoteId}
              disabled={busy}
              onChange={event => applyApprovedQuote(event.target.value)}
            >
              <option value="">Reserva avulsa (sem orçamento vinculado)</option>
              {prefillQuote && !options.approvedQuotes.some(q => q.id === prefillQuote.quote_document_id) && (
                <option value={prefillQuote.quote_document_id}>
                  {prefillQuote.quote_title} · {prefillQuote.contact_name} ({prefillQuote.vehicle_plate})
                </option>
              )}
              {options.approvedQuotes.map(quote => (
                <option key={quote.id} value={quote.id}>
                  {quote.title} · {quote.client_name} ({quote.vehicle_plate})
                </option>
              ))}
            </select>
            <span className="agenda-field-hint">
              Ao escolher um orçamento aprovado, cliente, veículo, serviço e descrição são preenchidos automaticamente.
            </span>
          </div>
        )}

        <div className="agenda-form-row">
          <div className="agenda-field">
            <label htmlFor="res-box">Box</label>
            <select
              ref={options.approvedQuotes.length === 0 ? firstInputRef : undefined}
              id="res-box"
              required
              value={resourceId}
              aria-invalid={invalidFields.has("resource_id") || undefined}
              disabled={busy || !options.resources.length}
              onChange={event => setResourceId(event.target.value)}
            >
              <option value="">Selecione um box ativo</option>
              {options.resources.map(box => (
                <option key={box.id} value={box.id}>
                  {box.name}
                  {box.description ? ` · ${box.description}` : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="agenda-field">
            <label htmlFor="res-status">Status inicial</label>
            <select
              id="res-status"
              value={initialStatus}
              disabled={busy}
              onChange={event => setInitialStatus(event.target.value as "pending_confirmation" | "confirmed")}
            >
              <option value="pending_confirmation">Aguardando recepção</option>
              <option value="confirmed">Confirmado</option>
            </select>
          </div>
        </div>

        <div className="agenda-form-row">
          <div className="agenda-field">
            <label htmlFor="res-contact">Cliente</label>
            <select
              id="res-contact"
              required
              value={contactId}
              aria-invalid={invalidFields.has("contact_id") || undefined}
              disabled={busy || !contactsWithPrefill.length}
              onChange={event => {
                const nextContactId = event.target.value;
                setContactId(nextContactId);
                const person = contactsWithPrefill.find(c => c.id === nextContactId);
                setAssetId(person?.assets.length === 1 ? person.assets[0].id : "");
              }}
            >
              <option value="">Selecione o cliente</option>
              {contactsWithPrefill.map(person => (
                <option key={person.id} value={person.id}>
                  {person.name}
                  {person.phone ? ` · ${person.phone}` : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="agenda-field">
            <label htmlFor="res-asset">Veículo</label>
            <select
              id="res-asset"
              required
              value={assetId}
              aria-invalid={invalidFields.has("asset_id") || undefined}
              disabled={busy || !availableAssets.length}
              onChange={event => setAssetId(event.target.value)}
            >
              <option value="">Selecione o veículo</option>
              {availableAssets.map(vehicle => (
                <option key={vehicle.id} value={vehicle.id}>
                  {vehicle.brand} {vehicle.model} · {vehicle.identifier}
                </option>
              ))}
            </select>
            {contactId && !availableAssets.length && (
              <span className="agenda-field-hint">Cadastre um veículo para este cliente em Clientes e veículos.</span>
            )}
          </div>
        </div>

        <div className="agenda-field">
          <label htmlFor="res-service">Serviço</label>
          <select
            id="res-service"
            required
            value={serviceId}
            aria-invalid={invalidFields.has("service_id") || undefined}
            disabled={busy || !options.services.length}
            onChange={event => handleServiceChange(event.target.value)}
          >
            <option value="">Selecione um serviço ativo</option>
            {options.services.map(service => (
              <option key={service.id} value={service.id}>
                {service.name} ({service.duration_value}{" "}
                {service.duration_unit === "days"
                  ? service.duration_value === 1
                    ? "dia"
                    : "dias"
                  : service.duration_value === 1
                    ? "hora"
                    : "horas"}
                )
              </option>
            ))}
          </select>
          <span className="agenda-field-hint">
            O término é calculado pela duração do serviço (inclusive serviços de vários dias) e pode ser ajustado abaixo.
          </span>
        </div>

        <div className="agenda-form-row">
          <div className="agenda-field">
            <label htmlFor="res-start-date">Data de início</label>
            <input
              id="res-start-date"
              type="date"
              required
              value={startDate}
              aria-invalid={invalidFields.has("starts_at") || undefined}
              disabled={busy}
              onChange={event => handleStartChange(event.target.value, startTime)}
            />
          </div>
          <div className="agenda-field">
            <label htmlFor="res-start-time">Hora de início</label>
            <input
              id="res-start-time"
              type="time"
              required
              value={startTime}
              aria-invalid={invalidFields.has("starts_at") || undefined}
              disabled={busy}
              onChange={event => handleStartChange(startDate, event.target.value)}
            />
          </div>
        </div>

        <div className="agenda-form-row">
          <div className="agenda-field">
            <label htmlFor="res-end-date">Data de término</label>
            <input
              id="res-end-date"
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
            <label htmlFor="res-end-time">Hora de término</label>
            <input
              id="res-end-time"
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
          <label htmlFor="res-description">Descrição do serviço no dia</label>
          <textarea
            id="res-description"
            required
            maxLength={1200}
            value={serviceDescription}
            aria-invalid={invalidFields.has("service_description") || undefined}
            disabled={busy}
            placeholder="Descreva etapas, peças, áreas do veículo ou cuidados previstos para a execução no dia."
            onChange={event => setServiceDescription(event.target.value)}
          />
        </div>

        <div className="agenda-field">
          <label htmlFor="res-notes">Observações operacionais (opcional)</label>
          <textarea
            id="res-notes"
            maxLength={1200}
            value={operationalNotes}
            disabled={busy}
            placeholder="Ex.: cliente entrega a chave às 08h; validar película nos faróis."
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
          <Button type="submit" disabled={busy || !options.resources.length || !options.services.length}>
            {busy ? "Salvando…" : "Criar reserva"}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
