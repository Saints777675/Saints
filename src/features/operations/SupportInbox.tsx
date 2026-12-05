"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, Checkbox } from "@/components/ui/controls";
import type { SupportInbox as Inbox, SupportReason, SupportState, AlertStatus, QuickReplyResult } from "./support-contract";
import { SupportComposer } from "./SupportComposer";

const modes: Record<SupportState, string> = {ai:"IA ativa", waiting_human:"Aguardando equipe", human:"Em atendimento humano"};
const reasons: Record<SupportReason, string> = {
  purchase_intent:"Intenção de compra", human_requested:"Solicitou atendimento humano",
  out_of_scope:"Dúvida fora do escopo", classification_unavailable:"Classificação indisponível",
};
const alerts: Record<AlertStatus, string> = {
  pending:"Aviso pendente", claimed:"Aviso em processamento", delivered:"Responsável avisado",
  failed:"Falha ao avisar", unknown:"Entrega do aviso incerta",
};
const senders = {customer:"Cliente", assistant:"Saints IA", human:"Equipe"};
const empty: Inbox = {threads:[], selected:null, hasMore:false};

function waitLabel(queuedAt: string, claimedAt: string) {
  const seconds = Math.max(0, Math.floor((Date.parse(claimedAt) - Date.parse(queuedAt)) / 1000));
  const minutes = Math.floor(seconds / 60);
  return minutes ? `${minutes} min ${seconds % 60} s` : `${seconds} s`;
}

class SupportError extends Error {
  constructor(readonly status: number) { super("Falha no atendimento"); }
}

async function supportRequest<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {cache: "no-store", ...options});
  if (!response.ok) throw new SupportError(response.status);
  const payload = await response.json() as {data: T};
  return payload.data;
}

type Props = {
  organizationId: string; userId: string; canOperate: boolean; canManage: boolean;
  simulated: boolean; timeZone: string; initialConversationId?: string;
};

export function SupportInbox({organizationId, userId, canOperate, canManage, simulated, timeZone, initialConversationId}: Props) {
  const endpoint = `/api/v1/organizations/${organizationId}/support`;
  const [inbox, setInbox] = useState<Inbox>(empty);
  const [selected, setSelected] = useState(initialConversationId);
  const [page, setPage] = useState(0);
  const [reload, setReload] = useState(0);
  const [readStatus, setReadStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [failure, setFailure] = useState("");
  const [simulationDraft, setSimulationDraft] = useState("");
  const [failAlert, setFailAlert] = useState(false);
  const [composer, setComposer] = useState<{conversationId: string;text: string}>();
  const pending = useRef(false);
  const lastEvent = useRef<{key: string; id: string} | null>(null);
  const detailHeading = useRef<HTMLHeadingElement>(null);
  const format = new Intl.DateTimeFormat("pt-BR", {dateStyle: "short", timeStyle: "short", timeZone});

  useEffect(() => {
    const query = new URLSearchParams({page: String(page)});
    if (selected) query.set("conversationId", selected);
    const controller = new AbortController();
    let refreshing = false;
    async function refresh() {
      if (refreshing || document.hidden) return;
      refreshing = true;
      try {
        const data = await supportRequest<Inbox>(`${endpoint}?${query}`, {signal: controller.signal});
        if (!controller.signal.aborted) {
          setInbox(data);
          setReadStatus("ready");
        }
      } catch {
        if (!controller.signal.aborted) setReadStatus("failed");
      } finally {
        refreshing = false;
      }
    }
    void refresh();
    const interval = window.setInterval(refresh, 12_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [endpoint, page, selected, reload]);

  function eventId(key: string) {
    if (lastEvent.current?.key !== key) lastEvent.current = {key, id: crypto.randomUUID()};
    return lastEvent.current.id;
  }

  async function change(operation: () => Promise<void>, confirmation: string) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setNotice("");
    setFailure("");
    try {
      await operation();
      setNotice(confirmation);
    } catch (error) {
      setFailure(error instanceof SupportError && error.status === 409
        ? "A conversa mudou. Confira o estado atualizado e tente novamente."
        : "Não foi possível concluir a ação. Confira a conversa e tente novamente.");
    } finally {
      pending.current = false;
      setBusy(false);
      setReload(value => value + 1);
    }
  }

  function select(id?: string) {
    setSelected(id);
    setNotice("");
    setFailure("");
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("conversationId", id);
    else url.searchParams.delete("conversationId");
    window.history.replaceState(null, "", url);
  }

  function simulate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = simulationDraft.trim();
    if (!text || !simulated || !canManage) return;
    const id = eventId(JSON.stringify(["simulate", selected, text, failAlert]));
    void change(async () => {
      const {conversationId} = await supportRequest<{conversationId: string}>(endpoint + "/simulate", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({conversationId:selected, eventId:id, text, failAlert}),
      });
      if (lastEvent.current?.id === id) lastEvent.current = null;
      select(conversationId);
      setPage(0);
      setSimulationDraft("");
      setFailAlert(false);
    }, "Mensagem simulada registrada.");
  }

  const current = inbox.selected?.id === selected ? inbox.selected : null;
  const message = composer?.conversationId === current?.id ? composer?.text ?? "" : "";
  function transition(action: "assume" | "release" | "reply") {
    if (!current) return;
    const args = {
      action, conversationId: current.id, revision: current.revision,
      ...(action === "reply" ? {text: message, eventId: eventId(JSON.stringify(["reply", current.id, message]))} : {}),
    };
    const confirmation = {assume:"Conversa assumida.",release:"Controle devolvido à IA.",reply:"Resposta simulada registrada."};
    void change(async () => {
      await supportRequest(endpoint, {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(args)});
      if (action === "reply") {
        lastEvent.current = null;
        setComposer(undefined);
      } else detailHeading.current?.focus();
    }, confirmation[action]);
  }

  const episode = current?.episode;
  return <>
    <h1>Atendimento</h1>
    {simulated && canManage && <section className="sa-card" aria-labelledby="support-simulation">
      <h2 id="support-simulation">Simular mensagem de cliente</h2>
      <p>Simulação local. Use dados fictícios para testar a fila de atendimento.</p>
      <form className="sa-form" onSubmit={simulate}>
        <label>Mensagem simulada
          <textarea value={simulationDraft} onChange={event => setSimulationDraft(event.target.value)}
            disabled={busy} required maxLength={1000}/>
        </label>
        <Checkbox checked={failAlert} onChange={event => setFailAlert(event.target.checked)} disabled={busy}>Simular falha no alerta</Checkbox>
        <div className="sa-actions">
          <Button type="submit" disabled={busy || !simulationDraft.trim()}>Simular mensagem</Button>
          <Button variant="secondary" disabled={busy || !selected} onClick={() => select()}>Nova conversa simulada</Button>
        </div>
      </form>
    </section>}
    <p role="status">{busy ? "Atualizando atendimento…" : notice}</p>
    {failure && <p role="alert">{failure}</p>}
    {readStatus === "failed" && <div className="sa-card">
      <p role="alert">A fila de atendimento está indisponível.</p>
      <Button variant="secondary" onClick={() => setReload(value => value + 1)}>Atualizar fila</Button>
      {selected && <Button variant="secondary" onClick={() => select()}>Limpar seleção</Button>}
    </div>}
    <div className="support-layout">
      <section className="sa-card" aria-labelledby="support-queue">
        <h2 id="support-queue">Caixa de entrada</h2>
        {readStatus === "loading" && <p>Carregando conversas…</p>}
        {readStatus === "ready" && !inbox.threads.length && <p>Nenhuma conversa nesta página.</p>}
        <ul className="sa-list support-queue">
          {inbox.threads.map(record => <li key={record.id}>
            <Button disabled={busy} variant="secondary" aria-pressed={record.id === selected} onClick={() => select(record.id)}>
              <strong>{record.label}</strong><span>{modes[record.state]}{record.hotLead ? " · Lead quente" : ""}</span>
              <time dateTime={record.updatedAt}>{format.format(new Date(record.updatedAt))}</time>
            </Button>
          </li>)}
        </ul>
        {(inbox.hasMore || page > 0) && <nav className="sa-actions" aria-label="Paginação do atendimento">
          <Button variant="secondary" disabled={busy || page === 0} onClick={() => setPage(value => value - 1)}>Página anterior</Button>
          <Button variant="secondary" disabled={busy || !inbox.hasMore} onClick={() => setPage(value => value + 1)}>Próxima página</Button>
        </nav>}
      </section>
      <section className="sa-card support-detail" aria-labelledby="support-detail">
        <h2 id="support-detail" ref={detailHeading} tabIndex={-1}>Conversa</h2>
        {!current && <p>{selected && readStatus !== "failed" ? "Carregando conversa…" : "Selecione uma conversa na caixa de entrada."}</p>}
        {current && <>
          <h3>{current.label}</h3>
          <dl className="support-facts">
            <div><dt>Controle</dt><dd>{modes[current.state]}</dd></div>
            {current.hotLead && <div><dt>Prioridade</dt><dd>Lead quente</dd></div>}
            {current.state === "human" && <div><dt>Responsável</dt><dd>{current.assigneeName ?? (current.assigneeId === userId ? "Você" : "Integrante da equipe")}</dd></div>}
            {episode && <>
              <div><dt>Motivo do transbordo</dt><dd>{reasons[episode.reason]}</dd></div>
              <div><dt>Notificação</dt><dd>{alerts[episode.alertStatus]}</dd></div>
              {episode.claimedAt && <div><dt>Tempo para assumir</dt><dd>{waitLabel(episode.queuedAt, episode.claimedAt)}</dd></div>}
            </>}
          </dl>
          <div className="sa-actions">
            {canOperate && current.state === "waiting_human" && <Button disabled={busy} onClick={() => transition("assume")}>Assumir conversa</Button>}
            {canOperate && current.state === "human" && (current.assigneeId === userId || canManage)
              && <Button variant="secondary" disabled={busy} onClick={() => transition("release")}>Devolver à IA</Button>}
          </div>
          {current.state !== "ai" && <p>A IA está pausada nesta conversa.</p>}
          <ol className="sa-list support-messages" aria-label="Mensagens da conversa">
            {current.messages.map(item => <li key={item.id}>
              <div><strong>{senders[item.role]}</strong><time dateTime={item.createdAt}>{format.format(new Date(item.createdAt))}</time></div>
              <p>{item.body}</p>
            </li>)}
          </ol>
          {simulated && canOperate && current.state === "human" && current.assigneeId === userId
            && <SupportComposer key={current.id} value={message} disabled={busy}
              onChange={text => setComposer({conversationId: current.id, text})} onSubmit={() => transition("reply")}
              availability={current.quickReplies}
              profileHref={"/app/settings/workspace?" + new URLSearchParams({organization:organizationId})}
              prepare={(shortcut, draftLength, signal) => supportRequest<QuickReplyResult>(endpoint + "/quick-reply", {
                method:"POST", headers:{"Content-Type":"application/json"}, signal,
                body:JSON.stringify({conversationId:current.id, revision:current.revision, shortcut, draftLength}),
              })}/>}
        </>}
      </section>
    </div>
  </>;
}
