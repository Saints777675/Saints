"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarCheck2, Check, Copy, Printer, QrCode } from "lucide-react";
import { Button } from "@/components/ui/controls";
import type { QuoteLinkedReservation } from "./studio-quote-contract";

const reservationStatusLabels: Record<QuoteLinkedReservation["status"], string> = {
  pending_confirmation: "Aguardando confirmação",
  confirmed: "Confirmada",
  completed: "Concluída",
};

function formatReservationWindow(reservation: QuoteLinkedReservation): string {
  const start = new Date(reservation.starts_at);
  const end = new Date(reservation.ends_at);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return `${reservation.starts_at} – ${reservation.ends_at}`;
  }
  try {
    const tz = reservation.time_zone || "America/Sao_Paulo";
    const dayFmt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: tz });
    const timeFmt = new Intl.DateTimeFormat("pt-BR", { timeStyle: "short", timeZone: tz });
    const startDay = dayFmt.format(start);
    const endDay = dayFmt.format(end);
    if (startDay === endDay) {
      return `${startDay} · ${timeFmt.format(start)} às ${timeFmt.format(end)}`;
    }
    return `${startDay} ${timeFmt.format(start)} até ${endDay} ${timeFmt.format(end)}`;
  } catch {
    return `${reservation.starts_at} – ${reservation.ends_at}`;
  }
}

function formatApprovalDate(decidedAt?: string | null, timeZone?: string): string | null {
  if (!decidedAt) return null;
  const date = new Date(decidedAt);
  if (Number.isNaN(date.getTime())) return null;
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      dateStyle: "short",
      timeStyle: "short",
      timeZone: timeZone || "America/Sao_Paulo",
    }).format(date);
  } catch {
    return date.toLocaleString("pt-BR");
  }
}

export function ApprovedQuoteReceiptPanel({
  studio,
  pixKey,
  reservation,
  decidedAt,
  quoteTitle,
}: {
  studio: string;
  pixKey?: string;
  reservation?: QuoteLinkedReservation | null;
  decidedAt?: string | null;
  quoteTitle?: string;
}) {
  const [copied, setCopied] = useState(false);
  const [copyFallback, setCopyFallback] = useState(false);
  const resetTimer = useRef<number | null>(null);
  const cleanPixKey = pixKey?.trim() ?? "";
  const formattedDecidedAt = formatApprovalDate(decidedAt, reservation?.time_zone);

  useEffect(() => {
    return () => {
      if (resetTimer.current !== null) {
        window.clearTimeout(resetTimer.current);
      }
    };
  }, []);

  async function copyPix() {
    if (!cleanPixKey) return;
    setCopyFallback(false);
    try {
      await navigator.clipboard.writeText(cleanPixKey);
      setCopied(true);
      if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
      resetTimer.current = window.setTimeout(() => setCopied(false), 2500);
    } catch {
      try {
        const helper = document.createElement("textarea");
        helper.value = cleanPixKey;
        helper.setAttribute("readonly", "");
        helper.style.position = "fixed";
        helper.style.opacity = "0";
        document.body.appendChild(helper);
        helper.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(helper);
        if (ok) {
          setCopied(true);
          if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
          resetTimer.current = window.setTimeout(() => setCopied(false), 2500);
          return;
        }
      } catch {
        // fallback handled below
      }
      setCopyFallback(true);
    }
  }

  return (
    <div className="quote-receipt-panel">
      <div className="quote-print-only">
        <p className="quote-print-title">Comprovante de Orçamento Aprovado</p>
        <p className="quote-print-meta">
          <strong>{studio}</strong>
          {quoteTitle ? ` · ${quoteTitle}` : ""}
          {" · Status: Aprovado"}
          {formattedDecidedAt ? ` em ${formattedDecidedAt}` : ""}
        </p>
      </div>

      {reservation && (
        <section className="quote-receipt-card quote-reservation-summary" aria-labelledby="quote-reservation-heading">
          <div className="quote-receipt-head">
            <CalendarCheck2 size={18} aria-hidden="true" />
            <h3 id="quote-reservation-heading">Reserva vinculada</h3>
          </div>
          <dl className="quote-reservation-facts">
            <div>
              <dt>Box</dt>
              <dd>{reservation.box_name}</dd>
            </div>
            <div>
              <dt>Horário</dt>
              <dd>{formatReservationWindow(reservation)}</dd>
            </div>
            <div>
              <dt>Situação</dt>
              <dd>{reservationStatusLabels[reservation.status]}</dd>
            </div>
          </dl>
        </section>
      )}

      {cleanPixKey && (
        <section className="quote-receipt-card quote-pix-card" aria-labelledby="quote-pix-heading">
          <div className="quote-receipt-head">
            <QrCode size={18} aria-hidden="true" />
            <h3 id="quote-pix-heading">Pix para pagamento do sinal</h3>
          </div>
          <p className="quote-secondary">
            Chave opcional do estúdio para cópia manual. Nenhum pagamento é processado automaticamente.
          </p>
          <div className="quote-pix-row">
            <code className="quote-pix-key">{cleanPixKey}</code>
            <Button
              type="button"
              variant="secondary"
              className="quote-print-hidden"
              onClick={() => void copyPix()}
            >
              {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
              {copied ? "Pix copiado" : "Copiar Pix"}
            </Button>
          </div>
          {copyFallback && (
            <small className="quote-secondary quote-print-hidden">Selecione e copie a chave Pix exibida acima.</small>
          )}
        </section>
      )}

      <div className="quote-receipt-actions quote-print-hidden">
        <Button type="button" variant="secondary" onClick={() => window.print()}>
          <Printer size={16} aria-hidden="true" />
          Baixar / Imprimir comprovante (PDF)
        </Button>
      </div>
    </div>
  );
}
