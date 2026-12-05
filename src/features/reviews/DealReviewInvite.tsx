"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/controls";
import { buildNeutralReviewInviteText } from "@/features/reviews/validation";
import type { ReviewsWorkspacePayload } from "@/server/modules/reviews/service";

const statusLabels: Record<string, string> = {
  pending: "Pendente",
  sent: "Enviado",
  failed: "Falhou",
  cancelled: "Cancelado",
};

export function DealReviewInvite({
  organization,
  crmId,
  opportunityId,
  contactName,
  contactId,
  outcome,
  writable,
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

  const load = useCallback(async (signal?: AbortSignal) => {
    if (outcome !== "won") return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ opportunityId });
      const response = await fetch(`/api/v1/organizations/${organization}/reviews?${params}`, { cache: "no-store", signal });
      if (!response.ok || signal?.aborted) return;
      const payload = (await response.json()) as { data?: ReviewsWorkspacePayload };
      if (!signal?.aborted && payload.data) setData(payload.data);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [opportunityId, organization, outcome]);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      if (!controller.signal.aborted) void load(controller.signal);
    });
    return () => controller.abort();
  }, [load]);

  if (outcome !== "won") return null;

  const activeInvite = data?.invites.find(item => item.opportunity_id === opportunityId && item.status !== "cancelled");
  const optedOut = Boolean(contactId && data?.optOuts.some(item => item.contact_id === contactId));

  async function dispatch(body: Record<string, unknown>, successMessage: string, copyText?: string) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/v1/organizations/${organization}/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await response.json()) as {
        data?: { invite?: { invite_text?: string; status?: string } };
        error?: { message?: string };
      };
      if (!response.ok) {
        throw new Error(payload.error?.message || "Não foi possível processar o convite de avaliação.");
      }
      const textToCopy = payload.data?.invite?.invite_text ?? copyText;
      if (copyText !== undefined && textToCopy && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(textToCopy).catch(() => undefined);
      }
      await load();
      if (payload.data?.invite?.status === "failed") {
        setMessage("O envio simulado falhou. O registro foi mantido no histórico para nova tentativa.");
      } else {
        setMessage(successMessage);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível processar o convite de avaliação.");
    } finally {
      setBusy(false);
    }
  }

  const previewText =
    activeInvite?.invite_text ??
    (data?.config.googleReviewUrl
      ? buildNeutralReviewInviteText({
          businessName: data.config.businessName,
          contactName,
          reviewLink: data.config.googleReviewUrl,
        })
      : "");

  return (
    <section className="sa-card reviews-deal-box" aria-labelledby={heading} aria-busy={loading}>
      <h3 id={heading}>Convite de avaliação no Google</h3>
      {!data && loading && <p>Carregando configuração de avaliação…</p>}
      {data && !data.available && <p>As configurações de avaliação aguardam a atualização do banco.</p>}
      {data && data.available && (!data.config.enabled || !data.config.googleReviewUrl) && (
        <p>
          Configure e ative o link oficial do Google em{" "}
          <Link href={`/app/settings/workspace?${new URLSearchParams({ organization })}`} prefetch={false}>
            Minha Empresa
          </Link>{" "}
          para preparar o convite após o encerramento.
        </p>
      )}

      {data && data.available && data.config.enabled && data.config.googleReviewUrl && optedOut && !activeInvite && (
        <p>Este contato solicitou não receber convites de avaliação.</p>
      )}

      {data && data.available && data.config.enabled && data.config.googleReviewUrl && (!optedOut || activeInvite) && (
        <>
          <p>
            Destino oficial:{" "}
            <a href={data.config.googleReviewUrl} target="_blank" rel="noopener noreferrer">
              {data.config.googleReviewUrl}
            </a>
          </p>

          {activeInvite ? (
            <div className="sa-form">
              <p>
                Estado atual: <strong>{statusLabels[activeInvite.status] ?? activeInvite.status}</strong> · Cliques:{" "}
                {activeInvite.click_count}
              </p>
              {activeInvite.failure_reason && <p>Motivo da falha: {activeInvite.failure_reason}</p>}
              <label>
                Texto pronto do convite
                <textarea className="sa-input" readOnly rows={4} value={activeInvite.invite_text} />
              </label>
              <div className="sa-actions">
                <Button
                  variant="secondary"
                  className="sa-compact-action"
                  onClick={() => {
                    if (navigator.clipboard?.writeText) {
                      void navigator.clipboard.writeText(activeInvite.invite_text).catch(() => undefined);
                    }
                    setMessage("Texto do convite copiado.");
                  }}
                >
                  Copiar texto
                </Button>
                <Link
                  className="button secondary sa-compact-action"
                  href={`/r/${activeInvite.public_token}/feedback`}
                  prefetch={false}
                >
                  Abrir página do convite
                </Link>
                {writable && (activeInvite.status === "pending" || activeInvite.status === "failed") && (
                  <>
                    <Button
                      className="sa-compact-action"
                      disabled={busy}
                      onClick={() =>
                        void dispatch(
                          { action: "retry", inviteId: activeInvite.id, mode: "manual" },
                          "Envio manual registrado.",
                          activeInvite.invite_text,
                        )
                      }
                    >
                      {activeInvite.status === "failed" ? "Tentar envio manual" : "Registrar envio manual"}
                    </Button>
                    {data.simulationAllowed && (
                      <Button
                        variant="secondary"
                        className="sa-compact-action"
                        disabled={busy}
                        onClick={() =>
                          void dispatch(
                            { action: "retry", inviteId: activeInvite.id, mode: "simulated" },
                            "Envio simulado registrado.",
                          )
                        }
                      >
                        {activeInvite.status === "failed" ? "Tentar novamente (simulado)" : "Enviar (simulado)"}
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      className="sa-compact-action"
                      disabled={busy}
                      onClick={() => {
                        setIdempotencyKey(crypto.randomUUID());
                        void dispatch({ action: "cancel", inviteId: activeInvite.id }, "Convite cancelado.");
                      }}
                    >
                      Cancelar pendente
                    </Button>
                  </>
                )}
              </div>
            </div>
          ) : (
            <div className="sa-form">
              <p>
                Revise o texto neutro e o link oficial antes de confirmar. Sem canal homologado, copie o texto e registre o envio manual.
              </p>
              <label>
                Prévia do convite neutro
                <textarea className="sa-input" readOnly rows={4} value={previewText} />
              </label>
              {writable && (
                <div className="sa-actions">
                  <Button
                    className="sa-compact-action"
                    disabled={busy}
                    onClick={() =>
                      void dispatch(
                        {
                          action: "prepare_or_send",
                          crmId,
                          opportunityId,
                          idempotencyKey,
                          mode: "manual",
                        },
                        "Convite preparado, copiado e registrado como envio manual.",
                        previewText,
                      )
                    }
                  >
                    Copiar e registrar envio manual
                  </Button>
                  <Button
                    variant="secondary"
                    className="sa-compact-action"
                    disabled={busy}
                    onClick={() =>
                      void dispatch(
                        {
                          action: "prepare_or_send",
                          crmId,
                          opportunityId,
                          idempotencyKey,
                          mode: "pending",
                        },
                        "Convite salvo como pendente.",
                      )
                    }
                  >
                    Salvar como pendente
                  </Button>
                  {data.simulationAllowed && (
                    <>
                      <Button
                        variant="secondary"
                        className="sa-compact-action"
                        disabled={busy}
                        onClick={() =>
                          void dispatch(
                            {
                              action: "prepare_or_send",
                              crmId,
                              opportunityId,
                              idempotencyKey,
                              mode: "simulated",
                            },
                            "Convite enviado no transporte simulado.",
                          )
                        }
                      >
                        Enviar (simulado)
                      </Button>
                      <Button
                        variant="secondary"
                        className="sa-compact-action"
                        disabled={busy}
                        onClick={() =>
                          void dispatch(
                            {
                              action: "prepare_or_send",
                              crmId,
                              opportunityId,
                              idempotencyKey,
                              mode: "simulated",
                              simulateFailure: true,
                            },
                            "",
                          )
                        }
                      >
                        Simular falha de envio
                      </Button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {message && <p role="status">{message}</p>}
    </section>
  );
}
