"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/controls";
import { workspacePath } from "./command-catalog";
import { studioToken } from "./studio-contract";

export function AcceptStudioInvitation() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function accept() {
    const token = studioToken.safeParse(window.location.hash.slice(1));
    if (!token.success) {
      setError("Abra o link completo enviado pelo dono do estúdio.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/v1/organizations/invitations/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: token.data }),
      });
      if (response.ok) {
        const { data } = await response.json();
        window.location.replace(workspacePath("/app", data.id));
        return;
      }
      setError(response.status === 401
        ? "Entre com o e-mail convidado e volte a esta aba para aceitar."
        : response.status === 403
          ? "Confira se entrou com o e-mail convidado ou peça um novo link ao dono do estúdio."
          : "Não foi possível aceitar o convite. Tente novamente.");
    } catch {
      setError("Não foi possível aceitar o convite. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <p>Use a conta Saints com o e-mail que recebeu o convite. Entre ou crie a conta em outra aba e volte aqui para aceitar.</p>
    <div className="sa-actions">
      <Button onClick={() => void accept()} disabled={busy}>Aceitar convite</Button>
      <Link href="/login" prefetch={false} target="_blank" rel="noopener noreferrer" className="button secondary">Entrar em outra aba</Link>
      <Link href="/register" prefetch={false} target="_blank" rel="noopener noreferrer" className="button secondary">Criar conta em outra aba</Link>
    </div>
    {error && <p role="alert">{error}</p>}
  </>;
}
