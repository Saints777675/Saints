"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowUp, ArrowUpRight, Copy, Orbit, Plus, Square } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { Button, Checkbox } from "@/components/ui/controls";
import { consumeGemini } from "./gemini-stream";
import { emptyLibrary, readLibrary, type ChatLibrary, type Conversation, type Turn } from "./chat-library";
import "@/styles/saints-chat.css";

const api = "/api/v1/assistant/gemini/";
const suggestions = [
  "O que faço quando um cliente está aguardando meu orçamento?",
  "Como organizo meus retornos de hoje?",
  "O que devo conferir antes de enviar uma proposta?",
];
type Page<T> = { items: T[]; has_more: boolean };
type Preferences = { history_available: boolean; history_enabled: boolean; memory_enabled: boolean };
type Progress = { done: boolean; phase: string; answer: string; conversation_id: string | null; error?: {message: string} };
type ImportSummary = { projects:number; links:number; existing:number; conflicts:number };
type ImportSource = { projects:ChatLibrary["projects"]; links:{conversation:string;project:string}[] };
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

async function requestProjects<T>(body?: object): Promise<T> {
  const response = await fetch("/api/v1/assistant/projects", body ? {
    method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body),
  } : {cache:"no-store"});
  if (response.status === 409) throw new Error("Já existe um projeto com este nome.");
  if (!response.ok) throw await responseError(response);
  return (await response.json()).data;
}

export function GeminiChat({ accountId, offer, actions, contextual, transport }: { accountId: string; offer: ReactNode; actions: ReactNode; contextual: boolean; transport: "json" | "stream" | "poll" }) {
  const storageKey = "saints-chat-session:" + accountId;
  const [messages, setMessages] = useState<Turn[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [library, setLibrary] = useState(emptyLibrary);
  const [remoteProjects, setRemoteProjects] = useState<ChatLibrary["projects"] | null>(null);
  const [importPreview, setImportPreview] = useState<{summary:ImportSummary;source:ImportSource} | null>(null);
  const [importMessage, setImportMessage] = useState("");
  const [project, setProject] = useState("");
  const [projectName, setProjectName] = useState("");
  const [creatingProject, setCreatingProject] = useState(false);
  const [actionsExpanded, setActionsExpanded] = useState(false);
  const [current, setCurrent] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [preferences, setPreferences] = useState(defaultPreferences);
  const [initializing, setInitializing] = useState(true);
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
  const localChat = library.chats.find(chat => chat.id === current);
  const projects = [...new Map([...library.projects, ...(remoteProjects ?? [])].map(item => [item.id,item])).values()];

  useEffect(() => {
    let canceled = false;
    async function load() {
      try {
        const local = readLibrary(storageKey);
        const [prefs, sync] = await Promise.all([
          request<Preferences>("ai/preferences"),
          requestProjects<ChatLibrary["projects"]>().catch(() => null),
        ]);
        if (canceled) return;
        setLibrary(local);
        setRemoteProjects(sync);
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
  }, [storageKey]);

  function saveLibrary(next: ChatLibrary) {
    setLibrary(next);
    try { sessionStorage.setItem(storageKey, JSON.stringify(next)); }
    catch { setError("A organização do chat fica disponível até você fechar ou recarregar a página."); }
  }

  function createProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = projectName.trim();
    if (!title) return;
    if (projects.some(item => item.title.toLocaleLowerCase("pt-BR") === title.toLocaleLowerCase("pt-BR"))) {
      setError("Já há um projeto com esse nome.");
      return;
    }
    const id = crypto.randomUUID();
    void withHistory(async () => {
      if (remoteProjects) {
        const saved = await requestProjects<{id:string;title:string}>({action:"create",project:{id,title}});
        setRemoteProjects(previous => [...(previous ?? []),saved]);
      } else {
        saveLibrary({ ...library, projects: [...library.projects, { id, title }] });
      }
      setProject(id);
      setProjectName("");
      setCreatingProject(false);
    });
  }

  function importProjects(confirm: boolean) {
    void withHistory(async () => {
      const localProjects = library.projects;
      const localChats = new Set(library.chats.map(chat => chat.id));
      const links = Object.entries(library.membership)
        .filter(([id,value]) => value && !localChats.has(id) && localProjects.some(item=>item.id===value))
        .map(([conversation,project]) => ({conversation,project}));
      const source = confirm ? importPreview?.source : {projects:localProjects,links};
      if (!source) return;
      const result = await requestProjects<ImportSummary>({action:"import",account:accountId,confirm,...source});
      if (!confirm) { setImportPreview({summary:result,source}); return; }
      setImportPreview(null);
      setImportMessage(`Projetos importados: ${result.projects}. Vínculos importados: ${result.links}. Já existentes: ${result.existing}. Conflitos: ${result.conflicts}.`);
      setRemoteProjects(await requestProjects<ChatLibrary["projects"]>());
      if (preferences.history_available) await loadChats(1);
    });
  }

  async function assignProject(conversation: string, target: string) {
    if (!remoteProjects || library.chats.some(chat=>chat.id===conversation)) {
      saveLibrary({...library,membership:{...library.membership,[conversation]:target}});
      return;
    }
    await requestProjects({action:"assign",conversation,project:target || null});
    setConversations(items => items.map(item=>item.id===conversation?{...item,project_id:target || null}:item));
  }

  function projectOf(chat: Conversation) {
    return remoteProjects && !library.chats.some(item=>item.id===chat.id) ? chat.project_id : library.membership[chat.id];
  }

  function start() {
    setCurrent(null);
    setMessages([]);
    setMessage("");
    setError("");
    setPhase("");
    setHasMessages(false);
    setConfirmDelete(false);
    setHistoryExpanded(false);
    setActionsExpanded(false);
    composer.current?.focus();
  }

  async function loadChats(page: number) {
    const list = await request<Page<Conversation>>("conversations?page=" + page);
    setConversations(previous => page === 1 ? list.items : [...new Map([...previous, ...list.items].map(chat => [chat.id, chat])).values()]);
    setChatPage(page);
    setHasChats(list.has_more);
  }

  async function openChat(id: string, page = 1) {
    const local = library.chats.find(chat => chat.id === id);
    if (local) {
      setMessages(local.turns);
      setCurrent(id);
      setHasMessages(false);
      setConfirmDelete(false);
      setHistoryExpanded(false);
      return;
    }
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
    if (!value || active.current || (current && !localChat && !preferences.history_enabled)) return;
    if (/\b(reagend\w*|conclu\w*|reabr\w*|marc\w*|alter\w*|edit\w*)\b/i.test(value)
      && /\b(retorno|pedido|orçamento|negociação)\b/i.test(value)) setActionsExpanded(true);
    const controller = new AbortController();
    const id = crypto.randomUUID();
    const reply = id + "-assistant";
    active.current = controller;
    setMessage("");
    setWorking(true);
    setError("");
    setPhase("Enviando pergunta…");
    const question: Turn = { id, role: "user", content: value };
    setMessages(previous => [...previous, question]);
    let answer = "";
    let result: { conversation_id?: string | null } | undefined;
    const progressPath = "ai/chat/progressive/" + id;

    function append(text: string) {
      answer += text;
      const turn: Turn = { id: reply, role: "assistant", content: answer };
      setMessages(previous => previous.at(-1)?.id === reply ? [...previous.slice(0, -1), turn] : [...previous, turn]);
    }

    try {
      const endpoint = transport === "poll" ? "ai/chat/progressive" : transport === "json" ? "ai/chat" : "ai/chat/stream";
      const response = await fetch(api + endpoint, {
        method: "POST", signal: controller.signal, cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request_id: id, conversation_id: localChat ? null : current, message: value,
          temporary: Boolean(localChat) || !preferences.history_enabled,
          acknowledge_privacy: true, include_agenda: includeAgenda }),
      });
      if (!response.ok || !response.body) throw await responseError(response);
      if (transport === "poll") {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(80_000)]);
        while (!signal.aborted) {
          const progress = await request<Progress>(progressPath, { signal });
          if (progress.error) throw new Error(progress.error.message);
          if (progress.answer.length > answer.length) append(progress.answer.slice(answer.length));
          if (progress.done) {
            result = progress;
            break;
          }
          setPhase(progress.answer ? "Escrevendo resposta…" : progress.phase);
          await new Promise(resolve => window.setTimeout(resolve, 350));
        }
        signal.throwIfAborted();
      } else if (transport === "json") {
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
      const target = saved ?? localChat?.id ?? id;
      const previousProject = !current ? project : localChat ? library.membership[current] : "";
      const membership = previousProject ? { ...library.membership, [target]: previousProject } : library.membership;
      if (saved) {
        setCurrent(saved);
        try {
          if (previousProject && (!remoteProjects || remoteProjects.some(item=>item.id===previousProject))) {
            await assignProject(saved,previousProject);
          }
        } catch { setError("A conversa foi salva. Escolha o projeto novamente para vincular."); }
        try { await loadChats(1); }
        catch { setError("A conversa foi salva. Reabra o histórico para localizar o registro."); }
      } else if ((!preferences.history_available || localChat) && answer.trim()) {
        const entry = { id: target, title: localChat?.title ?? value.split("\n")[0].slice(0, 80),
          turns: [...messages, question, { id: reply, role: "assistant" as const, content: answer }] };
        saveLibrary({ ...library, membership, chats: [entry, ...library.chats.filter(chat => chat.id !== target)] });
        setCurrent(target);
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
      if (transport === "poll") void request(progressPath, { method: "DELETE", signal: AbortSignal.timeout(5000) }).catch(() => undefined);
      active.current = null;
      setWorking(false);
      latest.current?.scrollIntoView({ block: "nearest" });
    }
  }

  const allChats = [...library.chats, ...conversations];
  const visibleChats = allChats.filter(chat => (!project || projectOf(chat) === project)
    && chat.title.toLocaleLowerCase("pt-BR").includes(search.trim().toLocaleLowerCase("pt-BR")));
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
        {initializing && <p>Carregando preferências…</p>}
        {!initializing && !preferences.history_available && <p>As conversas ficam nesta aba enquanto ela estiver aberta.</p>}
        {!initializing && !remoteProjects && <p>Os projetos ficam nesta aba enquanto a sincronização estiver indisponível.</p>}
        <h2>Projetos</h2>
        <div className="sa-actions saints-chat-projects">
          <Button variant="secondary" disabled={locked} onClick={() => setCreatingProject(value => !value)}><Plus size={16} aria-hidden="true"/> Novo projeto</Button>
        </div>
        {creatingProject && <form className="saints-chat-project-form" onSubmit={createProject}>
          <label>Nome do projeto<input className="sa-input" value={projectName} maxLength={80} required onChange={event => setProjectName(event.target.value)}/></label>
          <Button type="submit" disabled={locked || !projectName.trim()}>Criar projeto</Button>
        </form>}
        {remoteProjects && library.projects.length > 0 && <div className="sa-actions">
          <Button variant="secondary" disabled={locked} onClick={() => importProjects(false)}>Prévia da importação desta aba</Button>
          {importPreview && <>
            <p role="status">Origem: esta aba. Destino: sua conta Saints. Projetos novos: {importPreview.summary.projects}. Vínculos novos: {importPreview.summary.links}. Já existentes: {importPreview.summary.existing}. Conflitos: {importPreview.summary.conflicts}. Conversas temporárias continuam nesta aba.</p>
            <Button variant="secondary" disabled={locked} onClick={() => importProjects(true)}>Confirmar importação</Button>
            <Button variant="secondary" disabled={locked} onClick={() => setImportPreview(null)}>Cancelar importação</Button>
          </>}
          {importMessage && <p role="status">{importMessage}</p>}
        </div>}
        {projects.length > 0 && <ul aria-label="Projetos">
          <li><button type="button" aria-current={project === "" ? "true" : undefined} disabled={locked} onClick={() => setProject("")}>Todas as conversas</button></li>
          {projects.map(item => <li key={item.id}><button type="button" aria-current={project === item.id ? "true" : undefined} disabled={locked} onClick={() => setProject(item.id)}>{item.title}</button></li>)}
        </ul>}
          <h2 id="saints-chat-history">Conversas</h2>
          <label className="saints-chat-search">Buscar no histórico<input type="search" className="sa-input" value={search} onChange={event => setSearch(event.target.value)}/></label>
          {visibleChats.length === 0 && <p>{search ? "Nenhuma conversa carregada corresponde à busca." : "Nenhuma conversa salva."}</p>}
          <ul>{visibleChats.map(chat => <li key={chat.id}><button type="button" aria-current={current === chat.id ? "true" : undefined} disabled={locked} onClick={() => void withHistory(() => openChat(chat.id))}>{chat.title}</button></li>)}</ul>
          {hasChats && <Button variant="secondary" disabled={locked} onClick={() => void withHistory(() => loadChats(chatPage + 1))}>Ver conversas anteriores</Button>}
          {preferences.history_available && <details className="saints-chat-prefs"><summary>Privacidade e histórico</summary>
            <Checkbox checked={preferences.history_enabled} disabled={locked} onChange={event => void updatePreferences(event.target.checked, preferences.memory_enabled)}>Salvar novas conversas</Checkbox>
            <Checkbox checked={preferences.memory_enabled} disabled={locked || !preferences.history_enabled} onChange={event => void updatePreferences(preferences.history_enabled, event.target.checked)}>Usar mensagens recentes como contexto</Checkbox>
            <p>Desativar o histórico afeta novas mensagens. Você pode excluir conversas já salvas.</p>
          </details>}
        </div>
      </section>
      <section className="saints-chat-main" aria-labelledby="saints-chat-title">
        <div className="saints-chat-stage">
        {!fresh && <div className="saints-chat-title">
          <h2 id="saints-chat-title">{allChats.find(chat => chat.id === current)?.title ?? "Nova conversa"}</h2>
          {!confirmDelete && <Button variant="secondary" disabled={locked} onClick={() => setConfirmDelete(true)}>Limpar conversa</Button>}
          {confirmDelete && <div className="sa-actions">
            <p>Limpar remove esta conversa do histórico.</p>
            <Button variant="secondary" disabled={locked} onClick={() => void withHistory(async () => {
              if (current) {
                if (!localChat) await request("conversations/" + current, { method: "DELETE" });
                const membership = { ...library.membership };
                delete membership[current];
                saveLibrary({ ...library, membership, chats: library.chats.filter(chat => chat.id !== current) });
              }
              start();
              if (current && !localChat) await loadChats(1);
            })}>Limpar e excluir</Button>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>Cancelar</Button>
          </div>}
          {current && projects.length > 0 && <label className="saints-chat-project-select">Projeto desta conversa
            <select className="sa-input" value={projectOf(allChats.find(chat=>chat.id===current) ?? {id:current,title:""}) ?? ""} disabled={locked} onChange={event => {
              const target = event.target.value;
              void withHistory(() => assignProject(current,target));
            }}><option value="">Sem projeto</option>{(remoteProjects && !localChat ? remoteProjects : projects).map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select>
          </label>}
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
              : <Button type="submit" aria-describedby="saints-chat-privacy" disabled={locked || !message.trim() || Boolean(current && !localChat && !preferences.history_enabled)}><ArrowUp size={16} aria-hidden="true"/> Enviar</Button>}
          </div>
          <p id="saints-chat-privacy" className="saints-chat-privacy">Ao enviar, um serviço externo de IA processa a mensagem e pode usá-la para melhorar seus serviços. Use exemplos fictícios e retire dados pessoais ou confidenciais.</p>
          <details className="saints-chat-context"><summary>Contexto da conversa</summary>
            <Checkbox checked={includeAgenda} onChange={event => setIncludeAgenda(event.target.checked)} disabled={working}>Incluir somente os totais da minha agenda</Checkbox>
          </details>
          {current && !localChat && !preferences.history_enabled && <p>Para continuar este histórico, ative o salvamento ou abra um novo chat.</p>}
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
    <details className="sa-card saints-chat-offer" open={actionsExpanded} onToggle={event => setActionsExpanded(event.currentTarget.open)}><summary>Ações da Saints</summary>{actions}</details>
    {!contextual && <details className="sa-card saints-chat-offer"><summary>Preparar uma proposta a partir de um orçamento</summary>{offer}</details>}
  </div>;
}
