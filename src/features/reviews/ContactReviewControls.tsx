"use client";

import { useCallback, useEffect, useState } from "react";
import { Button, Checkbox } from "@/components/ui/controls";
import type { ReviewsWorkspacePayload } from "@/server/modules/reviews/service";

export function ContactReviewControls({
  organization,
  contactId,
  writable,
  canDeleteHistory,
}: {
  organization: string;
  contactId: string;
  writable: boolean;
  canDeleteHistory: boolean;
}) {
  const [data, setData] = useState<ReviewsWorkspacePayload | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async (signal?: AbortSignal) => {
    const params = new URLSearchParams({ contactId });
    const response = await fetch(`/api/v1/organizations/${organization}/reviews?${params}`, { cache: "no-store", signal });
    if (!response.ok || signal?.aborted) return;
    const payload = (await response.json()) as { data?: ReviewsWorkspacePayload };
    if (!signal?.aborted && payload.data) setData(payload.data);
  }, [contactId, organization]);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      if (!controller.signal.aborted) void load(controller.signal);
    });
    return () => controller.abort();
  }, [load]);

  if (!data || !data.available) return null;

  const isOptedOut = data.optOuts.some(item => item.contact_id === contactId);
  const contactInvites = data.invites.filter(item => item.contact_id === contactId);

  async function run(body: Record<string, unknown>, success: string) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/v1/organizations/${organization}/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await response.json()) as { error?: { message?: string } };
      if (!response.ok) throw new Error(payload.error?.message || "Não foi possível atualizar.");
      await load();
      setMessage(success);
      setConfirmDelete(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível atualizar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="reviews-contact-controls">
      <summary>Avaliações no Google ({contactInvites.length})</summary>
      <div className="sa-form">
        <p>
          Preferência do contato:{" "}
          <strong>{isOptedOut ? "Não receber convites de avaliação" : "Sem recusa registrada"}</strong>
        </p>
        {writable && (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() =>
              void run(
                {
                  action: "set_opt_out",
                  contactId,
                  enabled: !isOptedOut,
                  reason: !isOptedOut ? "Solicitado pelo contato" : "",
                },
                !isOptedOut ? "Opt-out registrado para este contato." : "Opt-out removido para este contato.",
              )
            }
          >
            {isOptedOut ? "Permitir convites novamente" : "Marcar opt-out de avaliações"}
          </Button>
        )}
        {canDeleteHistory && contactInvites.length > 0 && (
          <div className="sa-form">
            <Checkbox checked={confirmDelete} onChange={event => setConfirmDelete(event.currentTarget.checked)}>
              Confirmar exclusão do histórico de convites e feedbacks privados deste contato
            </Checkbox>
            <Button
              variant="secondary"
              disabled={busy || !confirmDelete}
              onClick={() =>
                void run({ action: "delete_contact_history", contactId }, "Histórico de avaliações do contato excluído.")
              }
            >
              Excluir histórico de avaliações
            </Button>
          </div>
        )}
        {message && <p role="status">{message}</p>}
      </div>
    </details>
  );
}
