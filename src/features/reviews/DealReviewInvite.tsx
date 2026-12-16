"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Button, Checkbox } from "@/components/ui/controls";
import { buildNeutralReviewInviteText } from "./validation";
import type { ReviewsWorkspacePayload } from "@/server/modules/reviews/service";

const statusLabels = { pending: "Pendente", sent: "Enviado", failed: "Falhou", cancelled: "Cancelado" };

export function DealReviewInvite({
  organization, crmId, opportunityId, contactName, contactId, outcome, writable,
}: {
  organization: string;
  crmId: string;
  opportunityId: string;
  contactName: string;
  contactId?: string | null;
  outcome: "open" | "won" | "lost";
  writable: boolean;
}) {
  const heading = useId();
  const [data, setData] = useState<ReviewsWorkspacePayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [confirmedInvite, setConfirmedInvite] = useState<string | null>(null);
  const invitationText = useRef<HTMLTextAreaElement>(null);
  const endpoint = `/api/v1/organizations/${organization}/reviews`;

  const load = useCallback(async (signal?: AbortSignal) => {
    if (outcome !== "won") return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ opportunityId });
      const response = await fetch(`${endpoint}?${params}`, { cache: "no-store", signal });
      if (!response.ok) throw new Error();
      const payload = (await response.json()) as { data: ReviewsWorkspacePayload };
      if (!signal?.aborted) setData(payload.data);
    } catch {
      if (!signal?.aborted) setMessage("Não foi possível carregar o convite agora.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [endpoint, opportunityId, outcome]);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      if (!controller.signal.aborted) void load(controller.signal);
    });
    return () => controller.abort();
  }, [load]);

  const activeInvite = data?.invites.find(item => item.opportunity_id === opportunityId && item.status !== "cancelled");
  const inviteId = activeInvite?.id;
  useEffect(() => {
    if (inviteId && message && document.activeElement === document.body) invitationText.current?.focus();
  }, [inviteId, message]);

  if (outcome !== "won") return null;

  const currentContact = contactId === undefined ? data?.selectedContactId : contactId;
  const optedOut = Boolean(currentContact && data?.optOuts.some(item => item.contact_id === currentContact));
  const configured = data?.available && data.config.enabled && data.config.googleReviewUrl;
  const unfinished = activeInvite?.status === "pending" || activeInvite?.status === "failed";
  const expired = activeInvite?.expired;
  const canDeliver = writable && unfinished && !optedOut && Boolean(currentContact) && !expired
    && Boolean(activeInvite && activeInvite.destination_url === data?.config.googleReviewUrl);

  async function dispatch(body: Record<string, unknown>, successMessage: string) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await response.json()) as { data?: { invite?: { status: string } }; error?: { message: string } };
      if (!response.ok) throw new Error(payload.error?.message || "Não foi possível processar o convite.");
      setConfirmedInvite(null);
      if (body.action === "cancel") setIdempotencyKey(crypto.randomUUID());
      await load();
      setMessage(payload.data?.invite?.status === "failed"
        ? "O envio simulado falhou. O convite ficou no histórico para nova tentativa."
        : successMessage);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível processar o convite.");
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function copyInvitation(text: string) {
    try {
      if (!navigator.clipboard?.writeText) throw new Error();
      await navigator.clipboard.writeText(text);
      setMessage("Texto copiado. Registre o envio manual depois de enviar ao cliente.");
    } catch {
      invitationText.current?.focus();
      invitationText.current?.select();
      setMessage("Use o comando de copiar do seu dispositivo no texto selecionado.");
    }
  }

  return (
    <section className="sa-card reviews-deal-box" aria-labelledby={heading} aria-busy={loading}>
      <h3 id={heading}>Convite de avaliação no Google</h3>
      {!data && loading && <p>Carregando configuração de avaliação…</p>}
      {data && !data.available && <p>As configurações de avaliação aguardam a atualização do banco.</p>}
      {data?.available && !configured && <p>
        Configure e ative o link oficial do Google em{" "}
        <Link href={`/app/settings/workspace?${new URLSearchParams({ organization })}`} prefetch={false}>Minha Empresa</Link>.
      </p>}
      {configured && optedOut && <p>Este contato solicitou não receber convites de avaliação.</p>}
      {configured && !currentContact && !activeInvite && <p>Vincule um contato cadastrado antes de preparar o convite.</p>}
      {configured && data && (
        <p>Destino oficial{" "}
          <a href={data.config.googleReviewUrl} target="_blank" rel="noopener noreferrer">{data.config.googleReviewUrl}</a>
        </p>
      )}
      {configured && data && !activeInvite && !optedOut && currentContact && (
        <div className="sa-form">
          <label>
            Prévia do convite neutro
            <textarea className="sa-input" readOnly rows={4} value={buildNeutralReviewInviteText({
              businessName: data.config.businessName, contactName, reviewLink: data.config.googleReviewUrl,
            })} />
          </label>
          {writable && <div className="sa-actions">
            <Button className="sa-compact-action" disabled={busy} onClick={() => void dispatch({
              action: "prepare", crmId, opportunityId, idempotencyKey,
            }, "Convite salvo como pendente. Revise e copie o texto.")}>Preparar convite</Button>
          </div>}
        </div>
      )}
      {data && activeInvite && (
        <div className="sa-form">
          <p>Estado atual: <strong>{statusLabels[activeInvite.status]}</strong> · Cliques {activeInvite.click_count}
            {activeInvite.simulated_click_count > 0 && <> · Cliques de teste {activeInvite.simulated_click_count}</>}
          </p>
          {activeInvite.failure_reason && <p>Motivo da falha: {activeInvite.failure_reason}</p>}
          {expired && <p>O link deste convite expirou.</p>}
          {unfinished && configured && activeInvite.destination_url !== data.config.googleReviewUrl &&
            <p>O destino mudou. Cancele este convite e prepare outro com o link atual.</p>}
          {canDeliver && configured && <>
            <label>
              Texto pronto do convite
              <textarea ref={invitationText} className="sa-input" readOnly rows={4} value={activeInvite.invite_text} />
            </label>
            <Checkbox checked={confirmedInvite === activeInvite.id}
              onChange={event => setConfirmedInvite(event.currentTarget.checked ? activeInvite.id : null)}>
              Confirmo que o contato autorizou o convite e que já fiz o envio manual.
            </Checkbox>
          </>}
          <div className="sa-actions">
            {canDeliver && configured && <>
              <Button variant="secondary" className="sa-compact-action"
                onClick={() => void copyInvitation(activeInvite.invite_text)}>Copiar texto</Button>
              <Button className="sa-compact-action" disabled={busy || confirmedInvite !== activeInvite.id}
                onClick={() => void dispatch({ action: "confirm_manual_send", inviteId: activeInvite.id, permissionConfirmed: true },
                  "Envio manual confirmado.")}>Confirmar envio manual</Button>
              {data.simulationAllowed && <>
                <Button variant="secondary" className="sa-compact-action" disabled={busy}
                  onClick={() => void dispatch({ action: "retry", inviteId: activeInvite.id }, "Envio simulado registrado.")}>
                  {activeInvite.status === "failed" ? "Tentar novamente (simulado)" : "Enviar (simulado)"}
                </Button>
                <Button variant="secondary" className="sa-compact-action" disabled={busy}
                  onClick={() => void dispatch({ action: "retry", inviteId: activeInvite.id, simulateFailure: true }, "")}>
                  Simular falha de envio
                </Button>
              </>}
            </>}
            {configured && !expired && activeInvite.destination_url === data.config.googleReviewUrl && (canDeliver || activeInvite.status === "sent") && (
              <Link className="button secondary sa-compact-action" href={`/r/${activeInvite.public_token}/feedback`}
                prefetch={false}>Abrir página do convite</Link>
            )}
            {writable && unfinished && <Button variant="secondary" className="sa-compact-action" disabled={busy}
              onClick={() => void dispatch({ action: "cancel", inviteId: activeInvite.id }, "Convite cancelado.")}>
              Cancelar pendente
            </Button>}
          </div>
        </div>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
