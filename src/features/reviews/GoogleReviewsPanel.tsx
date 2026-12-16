"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { Button, Field } from "@/components/ui/controls";
import type { ReviewsWorkspacePayload } from "@/server/modules/reviews/service";

const statusLabels: Record<string, string> = {
  pending: "Pendente",
  sent: "Enviado",
  failed: "Falhou",
  cancelled: "Cancelado",
};

const channelLabels: Record<string, string> = {
  manual: "Manual",
  simulated: "Simulado",
};

export function GoogleReviewsPanel({
  organization,
  writable,
  available,
}: {
  organization: string;
  writable: boolean;
  available: boolean;
}) {
  const heading = useId();
  const [data, setData] = useState<ReviewsWorkspacePayload | null>(null);
  const [loading, setLoading] = useState(available);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [recordedOn, setRecordedOn] = useState(() => new Date().toISOString().slice(0, 10));
  const [publicCount, setPublicCount] = useState("");
  const [sourceNote, setSourceNote] = useState("Perfil da Empresa no Google");

  const load = useCallback(async (signal?: AbortSignal) => {
    if (!available) return;
    setLoading(true);
    try {
      const response = await fetch(`/api/v1/organizations/${organization}/reviews`, { cache: "no-store", signal });
      if (!response.ok) throw new Error("Não foi possível carregar o histórico de avaliações.");
      const payload = (await response.json()) as { data?: ReviewsWorkspacePayload };
      if (!signal?.aborted && payload.data) setData(payload.data);
    } catch (error) {
      if (!signal?.aborted) {
        setFeedback(error instanceof Error ? error.message : "Não foi possível carregar o histórico de avaliações.");
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [available, organization]);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      if (!controller.signal.aborted) void load(controller.signal);
    });
    return () => controller.abort();
  }, [load]);

  async function run(body: Record<string, unknown>, successMessage: string) {
    if (busy) return;
    setBusy(true);
    setFeedback("");
    try {
      const response = await fetch(`/api/v1/organizations/${organization}/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await response.json()) as { error?: { message?: string } };
      if (!response.ok) {
        throw new Error(payload.error?.message || "Não foi possível concluir a ação.");
      }
      await load();
      setFeedback(successMessage);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Não foi possível concluir a ação.");
    } finally {
      setBusy(false);
    }
  }

  async function saveSnapshot(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const count = Number(publicCount);
    if (!Number.isInteger(count) || count < 0) {
      setFeedback("Informe o total atual de avaliações públicas como número inteiro.");
      return;
    }
    await run(
      {
        action: "record_snapshot",
        recordedOn,
        publicReviewCount: count,
        sourceNote,
      },
      "Registro semanal de avaliações salvo.",
    );
    setPublicCount("");
  }

  if (!available) return null;

  return (
    <section className="sa-card reviews-panel" aria-labelledby={heading} aria-busy={loading}>
      <h2 id={heading}>Motor de avaliações no Google</h2>
      <p>
        Acompanhe convites enviados, cliques sem cookies de rastreio, feedbacks privados paralelos e o total semanal de avaliações públicas.
      </p>

      {data && !data.available && (
        <p>As tabelas do motor de avaliações aguardam a aplicação da migration neste ambiente.</p>
      )}

      {data && data.available && (
        <>
          <div className="sa-grid sa-metrics" aria-label="Resumo de avaliações">
            <div className="sa-card">
              <span>Envios manuais confirmados</span>
              <strong>{data.summary.sent}</strong>
            </div>
            <div className="sa-card">
              <span>Cliques no link</span>
              <strong>{data.summary.clicks}</strong>
            </div>
            <div className="sa-card">
              <span>Feedbacks privados</span>
              <strong>{data.summary.privateFeedbacks}</strong>
            </div>
          </div>

          <p className="reviews-note">
            Envios simulados {data.summary.simulatedSent} · Cliques de teste {data.summary.simulatedClicks}.
            Os totais incluem os registros mantidos no histórico da empresa. A evolução do total público será avaliada durante o piloto.
          </p>

          {writable && (
            <details className="reviews-section">
              <summary>Registrar total semanal de avaliações públicas</summary>
              <form className="sa-form" onSubmit={event => void saveSnapshot(event)}>
                <Field
                  name="recorded_on"
                  type="date"
                  label="Data da conferência"
                  help=""
                  required
                  value={recordedOn}
                  onChange={event => setRecordedOn(event.currentTarget.value)}
                />
                <Field
                  name="public_review_count"
                  type="number"
                  min={0}
                  max={10000000}
                  label="Total de avaliações públicas no Google"
                  help="Número visível no Perfil da Empresa no Google (sem raspagem automática)."
                  required
                  value={publicCount}
                  onChange={event => setPublicCount(event.currentTarget.value)}
                />
                <Field
                  name="source_note"
                  label="Fonte conferida"
                  help=""
                  required
                  maxLength={140}
                  value={sourceNote}
                  onChange={event => setSourceNote(event.currentTarget.value)}
                />
                <Button type="submit" variant="secondary" disabled={busy}>
                  {busy ? "Salvando…" : "Salvar total semanal"}
                </Button>
              </form>
            </details>
          )}

          {data.snapshots.length > 0 && (
            <details className="reviews-section" open>
              <summary>Evolução semanal registrada ({data.snapshots.length})</summary>
              <ul className="sa-list">
                {data.snapshots.map(snapshot => (
                  <li key={snapshot.id}>
                    <strong>{snapshot.recorded_on}</strong> · {snapshot.public_review_count} avaliações públicas · {snapshot.source_note}
                  </li>
                ))}
              </ul>
            </details>
          )}

          <details className="reviews-section" open>
            <summary>Histórico de convites ({data.invites.length})</summary>
            {data.invites.length === 0 ? (
              <p>Nenhum convite preparado ainda. Ao marcar uma negociação como ganha, o convite aparece no atendimento encerrado.</p>
            ) : (
              <ul className="sa-list">
                {data.invites.map(invite => (
                  <li key={invite.id}>
                    <div>
                      <strong>{invite.opportunity_title}</strong> · {invite.contact_label || "Contato sem nome"} ·{" "}
                      <span>{statusLabels[invite.status] ?? invite.status}</span> ({channelLabels[invite.channel] ?? invite.channel})
                    </div>
                    <p>
                      Cliques {invite.click_count} ·{" "}
                      {invite.simulated_click_count > 0 && <>Cliques de teste {invite.simulated_click_count} ·{" "}</>}
                      {invite.status === "sent" && invite.confirmed_at && <>{invite.confirmed_by_label || "Equipe"} ·{" "}</>}
                      {(invite.sent_at ?? invite.created_at).slice(0, 10)}
                    </p>
                    {invite.failure_reason && <p>Motivo da falha: {invite.failure_reason}</p>}
                    {invite.channel === "manual" && invite.status === "sent" && !invite.manual_consent_confirmed_at && (
                      <p>Registro anterior à confirmação separada do envio manual.</p>
                    )}
                    {writable && (invite.status === "pending" || invite.status === "failed") && (
                      <div className="sa-actions">
                        <Link className="button secondary sa-compact-action" prefetch={false}
                          href={`/app/sales/opportunities?${new URLSearchParams({
                              organization, id: invite.opportunity_id,
                            })}`}
                        >
                          Abrir negociação
                        </Link>
                        {data.simulationAllowed && (
                          <Button
                            variant="secondary"
                            className="sa-compact-action"
                            disabled={busy}
                            onClick={() =>
                              void run(
                                { action: "retry", inviteId: invite.id },
                                "Envio simulado concluído.",
                              )
                            }
                          >
                            {invite.status === "failed" ? "Tentar novamente (simulado)" : "Enviar (simulado)"}
                          </Button>
                        )}
                        <Button
                          variant="secondary"
                          className="sa-compact-action"
                          disabled={busy}
                          onClick={() =>
                            void run({ action: "cancel", inviteId: invite.id }, "Convite cancelado.")
                          }
                        >
                          Cancelar convite
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </details>

          <details className="reviews-section">
            <summary>Feedbacks privados recebidos ({data.privateFeedbacks.length})</summary>
            {data.privateFeedbacks.length === 0 ? (
              <p>Nenhum comentário privado recebido até o momento.</p>
            ) : (
              <ul className="sa-list">
                {data.privateFeedbacks.map(item => (
                  <li key={item.id}>
                    <strong>{item.category}</strong> · {item.created_at.slice(0, 10)}
                    <p className="sa-pre">{item.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </details>
        </>
      )}

      {feedback && <p role="status">{feedback}</p>}
    </section>
  );
}
