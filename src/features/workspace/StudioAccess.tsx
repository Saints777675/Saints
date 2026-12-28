"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/controls";
import type { StudioTeamData } from "./studio-contract";

async function studioRequest<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(path, {
    cache: "no-store",
    ...(body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error?.message ?? "Não foi possível concluir a ação.");
  return payload.data;
}

export function StudioTeam({ organization, initial }: { organization: string; initial: StudioTeamData | null }) {
  const [team, setTeam] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [inviteLink, setInviteLink] = useState("");
  const [selected, setSelected] = useState<StudioTeamData["members"][number]>();
  const path = `/api/v1/organizations/${organization}/settings/team`;

  async function update(command: { action: "invite"; email: string } | { action: "deactivate"; member: string }) {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const result = await studioRequest<{ token?: string }>(path, command);
      if (result.token) {
        setInviteLink(`${window.location.origin}/convite#${result.token}`);
        setStatus("Convite criado. Compartilhe o link com a pessoa convidada.");
      } else {
        setSelected(undefined);
        setInviteLink("");
        setStatus("Acesso desativado.");
      }
      try {
        setTeam(await studioRequest<StudioTeamData>(path));
      } catch {
        setError("A alteração foi gravada. Recarregue a página para atualizar a lista.");
      }
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Não foi possível alterar a equipe.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="sa-card" aria-labelledby="studio-team-heading">
    <h2 id="studio-team-heading">Equipe e permissões</h2>
    <p>O dono gerencia as configurações e os acessos. A recepção opera o dia a dia do estúdio.</p>
    {team ? <>
      <ul className="sa-list">{team.members.map(member => <li key={member.id}>
        <strong>{member.email ?? "Conta do estúdio"}</strong>
        <p>{member.role === "owner" ? "Dono" : "Recepção"}</p>
        {member.role === "member" && <Button variant="secondary" disabled={busy}
          aria-label={`Desativar acesso de ${member.email ?? "membro da recepção"}`}
          onClick={() => setSelected(member)}>Desativar acesso</Button>}
      </li>)}</ul>
      {selected && <div className="sa-card">
        <p>Desativar o acesso de {selected.email ?? "membro da recepção"} ao estúdio?</p>
        <div className="sa-actions">
          <Button variant="secondary" disabled={busy} onClick={() => setSelected(undefined)}>Cancelar</Button>
          <Button disabled={busy} onClick={() => void update({ action: "deactivate", member: selected.id })}>Confirmar desativação</Button>
        </div>
      </div>}
      {team.invitations.length > 0 && <>
        <h3>Convites pendentes</h3>
        <ul className="sa-list">{team.invitations.map(invite => <li key={invite.id}>{invite.email}</li>)}</ul>
      </>}
      <form className="sa-form" onSubmit={event => {
        event.preventDefault();
        const email = String(new FormData(event.currentTarget).get("email") ?? "").trim();
        setInviteLink("");
        void update({ action: "invite", email });
      }}>
        <label htmlFor="studio-invite-email">E-mail da recepção</label>
        <input className="sa-input" id="studio-invite-email" name="email" type="email" autoComplete="off" required maxLength={254} />
        <div className="sa-actions"><Button type="submit" disabled={busy}>Criar convite</Button></div>
      </form>
      {inviteLink && <div className="sa-form">
        <label htmlFor="studio-invitation-link">Link do convite</label>
        <input className="sa-input" id="studio-invitation-link" value={inviteLink} readOnly onFocus={event => event.currentTarget.select()} />
        <div className="sa-actions"><Button variant="secondary" onClick={async () => {
          try { await navigator.clipboard.writeText(inviteLink); setStatus("Link copiado."); }
          catch { setStatus("Selecione e copie o link no campo acima."); }
        }}>Copiar link</Button></div>
      </div>}
    </> : <p role="status">A lista da equipe está indisponível. Recarregue a página para tentar novamente.</p>}
    {status && <p role="status">{status}</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}

export function SaintsStudioAccess() {
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const action = submitter instanceof HTMLButtonElement ? submitter.value : "activate";
    const form = new FormData(event.currentTarget);
    const id = String(form.get("studio") ?? "").trim();
    const reason = String(form.get("reason") ?? "").trim();
    setError("");
    setStatus("");
    if (action === "support" && reason.length < 5) {
      setError("Informe o motivo do acesso de suporte com pelo menos cinco caracteres.");
      return;
    }
    setBusy(true);
    try {
      const { name } = await studioRequest<{ name: string }>(
        `/api/v1/organizations/${encodeURIComponent(id)}/studio-access`,
        action === "support" ? { action, reason } : { action },
      );
      setStatus(action === "support" ? `Acesso de suporte registrado para ${name}.` : `Estética Automotiva ativada para ${name}.`);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Não foi possível concluir a ação.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="sa-card" aria-labelledby="saints-studio-heading">
    <h2 id="saints-studio-heading">Acesso da equipe Saints</h2>
    <form className="sa-form" onSubmit={event => void submit(event)}>
      <label htmlFor="saints-studio-id">ID da organização</label>
      <input className="sa-input" id="saints-studio-id" name="studio" required maxLength={36} spellCheck={false} />
      <label htmlFor="saints-support-reason">Motivo do acesso de suporte</label>
      <textarea id="saints-support-reason" name="reason" maxLength={300} rows={2} />
      <div className="sa-actions">
        <button type="submit" className="button primary" value="activate" disabled={busy}>Ativar Estética Automotiva</button>
        <button type="submit" className="button secondary" value="support" disabled={busy}>Consultar estúdio para suporte</button>
      </div>
    </form>
    {status && <p role="status">{status}</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
