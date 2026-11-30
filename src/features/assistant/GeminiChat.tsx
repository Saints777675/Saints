"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowUp, ArrowUpRight, Copy, Orbit, Plus, Square } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { Button, Checkbox } from "@/components/ui/controls";
import { consumeGemini } from "./gemini-stream";
import "@/styles/saints-chat.css";

const api = "/api/v1/assistant/gemini/";
const suggestions = [
  "O que faço quando um cliente está aguardando meu orçamento?",
  "Como organizo meus retornos de hoje?",
  "O que devo conferir antes de enviar uma proposta?",
];
type Turn = { id: string; role: "user" | "assistant"; content: string };
type Conversation = { id: string; title: string };
type Page<T> = { items: T[]; has_more: boolean };
type Preferences = { history_available: boolean; history_enabled: boolean; memory_enabled: boolean };
const defaultPreferences: Preferences = { history_available: false, history_enabled: false, memory_enabled: false };

async function responseError(response: Response) {
  const result = await response.json().catch(() => undefined);
  return new Error(result?.error?.message ?? "A Saints IA está indisponível. Tente novamente.");
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(api + path, { cache: "no-store", ...options });
  if (!response.ok) throw await responseError(response);
  return (await response.json()).data;
}

export function GeminiChat({ offer, contextual, transport }: { offer: ReactNode; contextual: boolean; transport: "json" | "stream" }) {
  const [messages, setMessages] = useState<Turn[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [current, setCurrent] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [preferences, setPreferences] = useState(defaultPreferences);
  const [initializing, setInitializing] = useState(true);
  const [consent, setConsent] = useState(false);
  const [includeAgenda, setIncludeAgenda] = useState(false);
  const [working, setWorking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [phase, setPhase] = useState("");
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [chatPage, setChatPage] = useState(1);
  const [messagePage, setMessagePage] = useState(1);
  const [hasChats, setHasChats] = useState(false);
  const [hasMessages, setHasMessages] = useState(false);
  const [historyExpanded, setHistoryExpanded] = useState(false);
  const active = useRef<AbortController | null>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const latest = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let canceled = false;
    async function load() {
      try {
        const prefs = await request<Preferences>("ai/preferences");
        if (canceled) return;
        setPreferences(prefs);
        if (prefs.history_available) {
          const list = await request<Page<Conversation>>("conversations");
          if (!canceled) {
            setConversations(list.items);
            setHasChats(list.has_more);
          }
        }
      } catch (reason) {
        if (!canceled) setError(String((reason as Error).message));
      } finally {
        if (!canceled) setInitializing(false);
      }
    }
    void load();
    return () => { canceled = true; active.current?.abort(); };
  }, []);

  function start() {
    setCurrent(null);
    setMessages([]);
    setMessage("");
    setError("");
    setPhase("");
    setHasMessages(false);
    setConfirmDelete(false);
    setHistoryExpanded(false);
    composer.current?.focus();
  }

  async function loadChats(page: number) {
    const list = await request<Page<Conversation>>("conversations?page=" + page);
    setConversations(previous => page === 1 ? list.items : [...new Map([...previous, ...list.items].map(chat => [chat.id, chat])).values()]);
    setChatPage(page);
    setHasChats(list.has_more);
  }

  async function openChat(id: string, page = 1) {
    const list = await request<Page<Turn>>("conversations/" + id + "/messages?page=" + page);
    setMessages(previous => page === 1 ? list.items : [...list.items, ...previous]);
    setCurrent(id);
    setMessagePage(page);
    setHasMessages(list.has_more);
    setConfirmDelete(false);
    if (page === 1) setHistoryExpanded(false);
  }

  async function withHistory(action: () => Promise<void>) {
    setError("");
    setLoading(true);
    try { await action(); }
    catch (reason) { setError(String((reason as Error).message)); }
    finally { setLoading(false); }
  }

  async function updatePreferences(history: boolean, memory: boolean) {
    const previous = preferences;
    const pending = { history_enabled: history, memory_enabled: history && memory };
    setPreferences({ ...previous, ...pending });
    await withHistory(async () => {
      try {
        setPreferences(await request<Preferences>("ai/preferences", {
          method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(pending),
        }));
        if (!history) start();
      } catch (reason) {
        setPreferences(previous);
        throw reason;
      }
    });
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = message.trim();
    if (!value || active.current || !consent || (current && !preferences.history_enabled)) return;
    const controller = new AbortController();
    const id = crypto.randomUUID();
    const reply = id + "-assistant";
    active.current = controller;
    setMessage("");
    setWorking(true);
    setError("");
    setPhase(transport === "json" ? "Preparando resposta…" : "Enviando pergunta…");
    setMessages(previous => [...previous, { id, role: "user", content: value }]);
    let answer = "";
    let result: { conversation_id?: string | null } | undefined;

    function append(text: string) {
      answer += text;
      const turn: Turn = { id: reply, role: "assistant", content: answer };
      setMessages(previous => previous.at(-1)?.id === reply ? [...previous.slice(0, -1), turn] : [...previous, turn]);
    }

    try {
      const response = await fetch(api + (transport === "json" ? "ai/chat" : "ai/chat/stream"), {
        method: "POST", signal: controller.signal, cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request_id: id, conversation_id: current, message: value,
          acknowledge_privacy: consent, include_agenda: includeAgenda }),
      });
      if (!response.ok || !response.body) throw await responseError(response);
      if (transport === "json") {
        const { data } = await response.json();
        if (typeof data?.answer === "string" && data.answer.trim()) {
          append(data.answer);
          result = { conversation_id: typeof data.conversation_id === "string" ? data.conversation_id : null };
        }
      } else {
        await consumeGemini(response.body, ({ type, data }) => {
          if (type === "status" && typeof data.message === "string") setPhase(data.message);
          if (type === "error") throw new Error(typeof data.message === "string" ? data.message : "Falha ao gerar resposta.");
          if (type === "delta" && typeof data.text === "string") append(data.text);
          if (type === "done") result = { conversation_id: typeof data.conversation_id === "string" ? data.conversation_id : null };
        });
      }
      if (!result) throw new Error("A conexão com a Saints IA foi interrompida.");
      const saved = result.conversation_id;
      if (saved) {
        setCurrent(saved);
        try { await loadChats(1); }
        catch { setError("A conversa foi salva. Reabra o histórico para localizar o registro."); }
      }
      setPhase(saved ? "Resposta gravada no histórico." : "Resposta pronta.");
    } catch (reason) {
      if (controller.signal.aborted) setPhase(transport === "json" ? "Espera interrompida." : "Resposta interrompida.");
      else {
        setPhase("");
        setError(String((reason as Error).message));
      }
      if (!answer) {
        setMessages(previous => previous.filter(turn => turn.id !== id));
        setMessage(value);
      }
    } finally {
      active.current = null;
      setWorking(false);
      latest.current?.scrollIntoView({ block: "nearest" });
    }
  }

  const visibleChats = conversations.filter(chat => chat.title.toLocaleLowerCase("pt-BR").includes(search.trim().toLocaleLowerCase("pt-BR")));
  const locked = working || loading || initializing;
  const fresh = messages.length === 0 && !current;
  return <div className="saints-ia-focus">
    <div className="saints-chat-heading">
      <div className="saints-chat-icon" aria-hidden="true"><Orbit size={24}/></div>
      <div><h1>Saints IA</h1><p>Assistente do seu espaço</p></div>
      <Link href="/app" className="button secondary sa-compact-action saints-chat-back" prefetch={false}>Voltar ao espaço</Link>
    </div>
    {contextual && <div className="saints-chat-offer">{offer}</div>}
    <div className={fresh ? "saints-chat saints-chat-fresh" : "saints-chat"}>
      <section className="saints-chat-history" aria-labelledby="saints-chat-history">
        <div className="saints-chat-history-actions">
          <Button variant="secondary" disabled={locked} className="saints-chat-new" onClick={start}><Plus size={17} aria-hidden="true"/> Novo chat</Button>
          <Button variant="secondary" className="saints-chat-history-toggle" aria-controls="saints-chat-history-content"
            aria-expanded={historyExpanded} onClick={() => setHistoryExpanded(value => !value)}>Histórico</Button>
        </div>
        <div id="saints-chat-history-content" className="saints-chat-history-content" data-expanded={historyExpanded}>
        <h2 id="saints-chat-history">Conversas</h2>
        {initializing && <p>Carregando preferências…</p>}
        {!initializing && !preferences.history_available && <p>Use um chat temporário. Você pode copiar a resposta antes de fechar.</p>}
        {preferences.history_available && <>
          <label className="saints-chat-search">Buscar no histórico<input type="search" className="sa-input" value={search} onChange={event => setSearch(event.target.value)}/></label>
          {visibleChats.length === 0 && <p>{search ? "Nenhuma conversa carregada corresponde à busca." : "Nenhuma conversa salva."}</p>}
          <ul>{visibleChats.map(chat => <li key={chat.id}><button type="button" aria-current={current === chat.id ? "true" : undefined} disabled={locked} onClick={() => void withHistory(() => openChat(chat.id))}>{chat.title}</button></li>)}</ul>
          {hasChats && <Button variant="secondary" disabled={locked} onClick={() => void withHistory(() => loadChats(chatPage + 1))}>Ver conversas anteriores</Button>}
          <details className="saints-chat-prefs"><summary>Privacidade e histórico</summary>
            <Checkbox checked={preferences.history_enabled} disabled={locked} onChange={event => void updatePreferences(event.target.checked, preferences.memory_enabled)}>Salvar novas conversas</Checkbox>
            <Checkbox checked={preferences.memory_enabled} disabled={locked || !preferences.history_enabled} onChange={event => void updatePreferences(preferences.history_enabled, event.target.checked)}>Usar mensagens recentes como contexto</Checkbox>
            <p>Desativar o histórico afeta novas mensagens. Você pode excluir conversas já salvas.</p>
          </details>
        </>}
        </div>
      </section>
      <section className="saints-chat-main" aria-labelledby="saints-chat-title">
        <div className="saints-chat-stage">
        {!fresh && <div className="saints-chat-title">
          <h2 id="saints-chat-title">{conversations.find(chat => chat.id === current)?.title ?? "Nova conversa"}</h2>
          {current && !confirmDelete && <Button variant="secondary" disabled={locked} onClick={() => setConfirmDelete(true)}>Excluir conversa</Button>}
          {current && confirmDelete && <div className="sa-actions">
            <Button variant="secondary" disabled={locked} onClick={() => void withHistory(async () => {
              await request("conversations/" + current, { method: "DELETE" });
              start();
              await loadChats(1);
            })}>Confirmar exclusão</Button>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>Cancelar</Button>
          </div>}
        </div>}
        {fresh && <div className="saints-chat-empty">
          <h2 id="saints-chat-title">O que você quer resolver hoje?</h2>
          <p>Faça uma pergunta sobre a Saints ou sobre outro assunto.</p>
        </div>}
        {hasMessages && current && <Button variant="secondary" disabled={locked} onClick={() => void withHistory(() => openChat(current, messagePage + 1))}>Carregar mensagens anteriores</Button>}
        <div className="saints-chat-messages" aria-label="Mensagens da conversa">
          {messages.map(turn => <article className={"saints-chat-turn " + turn.role} key={turn.id}>
            <strong>{turn.role === "user" ? "Você" : "Saints IA"}</strong>
            {turn.role === "assistant" ? <>
              <ReactMarkdown skipHtml unwrapDisallowed allowedElements={["p","em","strong","ul","ol","li","blockquote","h1","h2","h3","pre","code","hr","br"]}>{turn.content}</ReactMarkdown>
              <Button variant="secondary" className="sa-compact-action" disabled={working} onClick={async () => {
                try { await navigator.clipboard.writeText(turn.content); setPhase("Resposta copiada."); }
                catch { setError("Não foi possível copiar. Selecione o texto para copiar."); }
              }}><Copy size={14} aria-hidden="true"/> Copiar resposta</Button>
            </> : <p className="sa-pre">{turn.content}</p>}
          </article>)}
          <div ref={latest}/>
        </div>
        <form className="saints-chat-composer" onSubmit={send}>
          <div className="saints-chat-input-row">
            <div className="saints-chat-input">
              <label htmlFor="saints-chat-message">Sua mensagem</label>
              <textarea id="saints-chat-message" ref={composer} rows={2} value={message} maxLength={8000}
                onChange={event => setMessage(event.target.value)} placeholder="Escreva sua pergunta" disabled={working} required/>
            </div>
            {working ? <Button variant="secondary" onClick={event => { event.preventDefault(); active.current?.abort(); }}><Square size={14} aria-hidden="true"/> {transport === "json" ? "Parar de esperar" : "Interromper"}</Button>
              : <Button type="submit" disabled={locked || !message.trim() || !consent || Boolean(current && !preferences.history_enabled)}><ArrowUp size={16} aria-hidden="true"/> Enviar</Button>}
          </div>
          <p className="saints-chat-privacy">{!preferences.history_available && !initializing && <strong>Chat temporário. </strong>}Um serviço externo de IA processa as mensagens e pode usá-las para melhorar seus serviços. Use exemplos fictícios e retire dados pessoais ou confidenciais.</p>
          <Checkbox checked={consent} onChange={event => setConsent(event.target.checked)} disabled={working}>Autorizo o processamento da minha mensagem pelo serviço externo de IA.</Checkbox>
          <details className="saints-chat-context"><summary>Contexto da conversa</summary>
            <Checkbox checked={includeAgenda} onChange={event => setIncludeAgenda(event.target.checked)} disabled={working}>Incluir somente os totais da minha agenda</Checkbox>
          </details>
          {current && !preferences.history_enabled && <p>Para continuar este histórico, ative o salvamento ou abra um novo chat.</p>}
          <p className="saints-chat-status" role="status" aria-live="polite">{phase}</p>
          {error && <p role="alert">{error}</p>}
        </form>
        {fresh && <div className="saints-chat-starters">
          <div className="saints-chat-suggestions">{suggestions.map(example =>
            <button type="button" key={example} disabled={locked} onClick={() => { setMessage(example); composer.current?.focus(); }}>{example}<ArrowUpRight size={16} aria-hidden="true"/></button>
          )}</div>
          <div className="sa-actions"><Link href="/app#agenda" className="button secondary sa-compact-action">Ver agenda</Link><Link href="/app/crm" className="button secondary sa-compact-action">Abrir orçamentos</Link><Link href="/app/help" className="button secondary sa-compact-action">Ajuda</Link></div>
        </div>}
        </div>
      </section>
    </div>
    {!contextual && <details className="sa-card saints-chat-offer"><summary>Preparar uma proposta a partir de um orçamento</summary>{offer}</details>}
  </div>;
}
