"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowUp, ArrowUpRight, Copy, Plus, Square } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { Button, Checkbox } from "@/components/ui/controls";
import { Signature } from "@/components/layout/Signature";
import { AssistantPreferences, modes, type Profile } from "./AssistantPreferences";
import type { AssistantStep } from "./knowledge";
import { consumeGemini } from "./gemini-stream";
import { emptyLibrary, readLibrary, type ChatLibrary, type Conversation, type Turn } from "./chat-library";
import "@/styles/saints-chat.css";

const api = "/api/v1/assistant/gemini/";
const efforts = { auto: "Automático", fast: "Rápido", balanced: "Equilibrado", advanced: "Avançado" } as const;
const links: Record<AssistantStep, [string, string]> = {
  budget: ["Abrir orçamentos", "/app/crm"],
  agenda: ["Ver agenda", "/app#agenda"],
  proposal: ["Escolher orçamento para proposta", "/app/assistant#oferta"],
};
const suggestions = [
  "O que faço quando um cliente está aguardando meu orçamento?",
  "Como organizo meus retornos de hoje?",
  "O que devo conferir antes de enviar uma proposta?",
];
type Page<T> = { items: T[]; has_more: boolean };
type Preferences = { history_available: boolean; history_enabled: boolean; memory_enabled: boolean };
type Usage = { day: number; day_limit: number; month: number; month_limit: number };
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

export function GeminiChat({ accountId, offer, actions, operational, backHref = "/app", contextual, transport }: {
  accountId: string;
  offer: ReactNode;
  actions: ReactNode;
  operational?: ReactNode;
  backHref?: string;
  contextual: boolean;
  transport: "json" | "stream" | "poll" | "local";
}) {
  const localOnly = transport === "local";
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
  const [searchResults, setSearchResults] = useState<Page<Conversation> & { query: string; page: number } | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [preferences, setPreferences] = useState(defaultPreferences);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [mode, setMode] = useState<Profile["mode"] | "">("");
  const [effort, setEffort] = useState<keyof typeof efforts>("auto");
  const [temporary, setTemporary] = useState(false);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [rated, setRated] = useState<Record<string, boolean>>({});
  const [initializing, setInitializing] = useState(true);
  const [includeAgenda, setIncludeAgenda] = useState(false);
  const [working, setWorking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [phase, setPhase] = useState("");
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newTitle, setNewTitle] = useState<string | null>(null);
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
        const [prefs, sync, personalization, quota] = await Promise.all([
          localOnly ? defaultPreferences : request<Preferences>("ai/preferences"),
          requestProjects<ChatLibrary["projects"]>().catch(() => null),
          localOnly ? null : request<Profile>("ai/profile").catch(() => null),
          localOnly ? null : request<Usage>("ai/usage").catch(() => null),
        ]);
        if (canceled) return;
        setLibrary(local);
        setRemoteProjects(sync);
        setPreferences(prefs);
        setProfile(personalization);
        setUsage(quota);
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
  }, [storageKey, localOnly]);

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
    setTemporary(false);
    setPhase("");
    setHasMessages(false);
    setConfirmDelete(false);
    setNewTitle(null);
    setHistoryExpanded(false);
    setActionsExpanded(false);
    composer.current?.focus();
  }

  async function loadChats(page: number, archived = showArchived) {
    const params = new URLSearchParams({ page: String(page), archived: String(archived) });
    const list = await request<Page<Conversation>>("conversations?" + params);
    setConversations(previous => page === 1 ? list.items : [...new Map([...previous, ...list.items].map(chat => [chat.id, chat])).values()]);
    setChatPage(page);
    setHasChats(list.has_more);
  }

  async function searchChats(query: string, page = 1) {
    const params = new URLSearchParams({ q: query, page: String(page), archived: String(showArchived) });
    const results = await request<Page<Conversation>>("conversations?" + params);
    setSearchResults(previous => ({
      ...results, query, page, items: page === 1 ? results.items : [...new Map([
        ...(previous?.items ?? []), ...results.items,
      ].map(chat => [chat.id, chat])).values()],
    }));
  }

  async function openChat(id: string, page = 1) {
    setTemporary(false);
    setNewTitle(null);
    const local = library.chats.find(chat => chat.id === id);
    if (local) {
      setMessages(local.turns);
      setCurrent(id);
      setHasMessages(false);
      setConfirmDelete(false);
      setHistoryExpanded(false);
      return;
    }
    const list = await request<Page<Turn> & { ratings?: Record<string, boolean> }>("conversations/" + id + "/messages?page=" + page);
    setMessages(previous => page === 1 ? list.items : [...list.items, ...previous]);
    if (list.ratings) setRated(previous => ({ ...previous, ...list.ratings }));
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

  async function editChat(id: string, changes: Partial<Pick<Conversation, "title" | "favorite" | "archived">>) {
    if (library.chats.some(chat => chat.id === id)) {
      saveLibrary({ ...library, chats: library.chats.map(chat => chat.id === id ? { ...chat, ...changes } : chat) });
    } else {
      await request("conversations/" + id, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(changes),
      });
      setConversations(previous => previous.map(chat => chat.id === id ? { ...chat, ...changes } : chat));
      setSearchResults(previous => previous && ({
        ...previous, items: previous.items.map(chat => chat.id === id ? { ...chat, ...changes } : chat),
      }));
      await loadChats(1);
    }
    setNewTitle(null);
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

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage(message.trim());
  }

  async function sendMessage(value: string) {
    if (!value || active.current || loading || initializing || (current && !localChat && !preferences.history_enabled)) return;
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
    let next: AssistantStep | undefined;
    let result: { conversation_id?: string | null } | undefined;
    const progressPath = "ai/chat/progressive/" + id;

    function append(text: string) {
      answer += text;
      const turn: Turn = { id: reply, role: "assistant", content: answer, next };
      setMessages(previous => previous.at(-1)?.id === reply ? [...previous.slice(0, -1), turn] : [...previous, turn]);
    }

    try {
      const endpoint = transport === "poll" ? "ai/chat/progressive" : transport === "json" ? "ai/chat" : "ai/chat/stream";
      const response = await fetch(localOnly ? "/api/v1/assistant/chat" : api + endpoint, {
        method: "POST", signal: controller.signal, cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(localOnly ? { question: value } : {
          request_id: id, conversation_id: localChat ? null : current, message: value,
          temporary: temporary || Boolean(localChat) || !preferences.history_enabled,
          acknowledge_privacy: true, include_agenda: includeAgenda, mode: mode || undefined, effort,
        }),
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
      } else if (transport === "json" || localOnly) {
        const { data } = await response.json();
        if (typeof data?.answer === "string" && data.answer.trim()) {
          if (localOnly && (data.next === "budget" || data.next === "agenda" || data.next === "proposal")) next = data.next;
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
        setMessages(previous => previous.map(turn => turn.id === reply ? { ...turn, turn_id: id } : turn));
        try {
          if (previousProject && (!remoteProjects || remoteProjects.some(item=>item.id===previousProject))) {
            await assignProject(saved,previousProject);
          }
        } catch { setError("A conversa foi salva. Escolha o projeto novamente para vincular."); }
        try { await loadChats(1); }
        catch { setError("A conversa foi salva. Reabra o histórico para localizar o registro."); }
      } else if (!temporary && (!preferences.history_available || localChat) && answer.trim()) {
        const entry = { ...localChat, id: target, title: localChat?.title ?? value.split("\n")[0].slice(0, 80),
          turns: [...messages, question, { id: reply, role: "assistant" as const, content: answer, next }] };
        saveLibrary({ ...library, membership, chats: [entry, ...library.chats.filter(chat => chat.id !== target)] });
        setCurrent(target);
      }
      setPhase(saved ? "Resposta gravada no histórico." : temporary ? "Resposta pronta. Esta conversa é temporária." : "Resposta pronta.");
    } catch (reason) {
      if (controller.signal.aborted) setPhase(transport === "json" ? "Espera interrompida." : "Resposta interrompida.");
      else {
        setPhase("");
        setError(String((reason as Error).message));
      }
      setMessages(previous => previous.filter(turn => turn.id !== id && turn.id !== reply));
      setMessage(value);
    } finally {
      if (transport === "poll") void request(progressPath, { method: "DELETE", signal: AbortSignal.timeout(5000) }).catch(() => undefined);
      if (!localOnly) void request<Usage>("ai/usage").then(setUsage).catch(() => undefined);
      active.current = null;
      setWorking(false);
      latest.current?.scrollIntoView({ block: "nearest" });
    }
  }

  const matched = searchResults?.query === search.trim() ? searchResults : null;
  const allChats = [...library.chats, ...new Map([...conversations, ...(searchResults?.items ?? [])].map(chat => [chat.id, chat])).values()];
  const selectedChat = allChats.find(chat => chat.id === current);
  const lastQuestion = messages.at(-2);
  const visibleChats = [...library.chats, ...(matched?.items ?? conversations)].filter(chat => Boolean(chat.archived) === showArchived
    && (!project || projectOf(chat) === project) && chat.title.toLocaleLowerCase("pt-BR").includes(search.trim().toLocaleLowerCase("pt-BR")))
    .sort((first, second) => Number(Boolean(second.favorite)) - Number(Boolean(first.favorite)));
  const locked = working || loading || initializing;
  const canSend = !locked && Boolean(message.trim()) && !(current && !localChat && !preferences.history_enabled);
  const fresh = messages.length === 0 && !current;
  const guidance = suggestions.map((question, index) => ({ question, title: ["Organizar pedidos", "Planejar retornos", "Revisar proposta"][index] }));
  return <div className="saints-ia-focus">
    <div className={fresh ? "saints-chat saints-chat-fresh" : "saints-chat"}>
      <section className="saints-chat-history" aria-labelledby="saints-chat-history">
        <div className="saints-chat-heading">
          <Signature chromeMark symbolOnly/>
          <h1>Saints IA</h1>
        </div>
        <Link href={backHref} className="saints-chat-back" prefetch={false}>Voltar ao espaço</Link>
        <div className="saints-chat-history-actions">
          <Button variant="secondary" disabled={locked} className="saints-chat-new" onClick={start}><Plus size={17} aria-hidden="true"/> Novo chat</Button>
          <Button variant="secondary" className="saints-chat-history-toggle" aria-controls="saints-chat-history-content"
            aria-expanded={historyExpanded} onClick={() => setHistoryExpanded(value => !value)}>Histórico</Button>
        </div>
        <div id="saints-chat-history-content" className="saints-chat-history-content" data-expanded={historyExpanded}>
        {initializing && <p>Carregando preferências…</p>}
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
          {(localOnly || profile || !preferences.history_available) && <Button variant="secondary" disabled={locked}
            aria-pressed={showArchived} onClick={() => void withHistory(async () => {
              const next = !showArchived;
              if (preferences.history_available) await loadChats(1, next);
              setShowArchived(next);
              setSearchResults(null);
            })}>{showArchived ? "Mostrar ativas" : "Mostrar arquivadas"}</Button>}
          <form className="saints-chat-search" onSubmit={event => {
            event.preventDefault();
            if (search.trim() && preferences.history_available) void withHistory(() => searchChats(search.trim()));
          }}>
            <label>Buscar no histórico<input type="search" className="sa-input" value={search} maxLength={80} onChange={event => setSearch(event.target.value)}/></label>
            {preferences.history_available && search.trim() && <Button variant="secondary" type="submit" disabled={locked}>Buscar nas conversas salvas</Button>}
          </form>
          {visibleChats.length === 0 && <p>{search ? "Nenhuma conversa corresponde à busca nesta lista." : "Nenhuma conversa salva."}</p>}
          <ul>{visibleChats.map(chat => <li key={chat.id}><button type="button" aria-current={current === chat.id ? "true" : undefined} disabled={locked} onClick={() => void withHistory(() => openChat(chat.id))}>{chat.title}</button></li>)}</ul>
          {(matched ? matched.has_more : hasChats) && <Button variant="secondary" disabled={locked} onClick={() =>
            void withHistory(() => matched ? searchChats(matched.query, matched.page + 1) : loadChats(chatPage + 1))}>Ver conversas anteriores</Button>}
          {preferences.history_available && <details className="saints-chat-prefs"><summary>Privacidade e histórico</summary>
            <Checkbox checked={preferences.history_enabled} disabled={locked} onChange={event => void updatePreferences(event.target.checked, preferences.memory_enabled)}>Salvar novas conversas</Checkbox>
            <Checkbox checked={preferences.memory_enabled} disabled={locked || !preferences.history_enabled} onChange={event => void updatePreferences(preferences.history_enabled, event.target.checked)}>Usar mensagens recentes como contexto</Checkbox>
            <p>Desativar o histórico afeta novas mensagens. Você pode excluir conversas já salvas.</p>
          </details>}
          {profile && <AssistantPreferences profile={profile} onChange={setProfile} request={request} projects={remoteProjects ?? []} disabled={locked}/>}
          {usage && <details className="saints-chat-prefs"><summary>Uso da IA</summary>
            <p>{usage.day} de {usage.day_limit} solicitações em 24 horas. {usage.month} de {usage.month_limit} em 30 dias.</p>
          </details>}
        </div>
      </section>
      <section className="saints-chat-main" aria-labelledby="saints-chat-title">
        {operational && <div className="saints-ai-ops-stage">{operational}</div>}
        <div className="saints-chat-stage">
        {contextual && <div className="saints-chat-contextual-offer">{offer}</div>}
        {!fresh && <div className="saints-chat-title">
          <h2 id="saints-chat-title">{selectedChat?.title ?? (temporary ? "Conversa temporária" : "Nova conversa")}</h2>
          {!confirmDelete && <Button variant="secondary" disabled={locked} onClick={() => setConfirmDelete(true)}>Limpar conversa</Button>}
          {confirmDelete && <div className="sa-actions">
            <p>{temporary ? "Limpar remove as mensagens desta tela." : "Limpar remove esta conversa do histórico."}</p>
            <Button variant="secondary" disabled={locked} onClick={() => void withHistory(async () => {
              if (current) {
                if (!localChat) await request("conversations/" + current, { method: "DELETE" });
                const membership = { ...library.membership };
                delete membership[current];
                saveLibrary({ ...library, membership, chats: library.chats.filter(chat => chat.id !== current) });
                setSearchResults(previous => previous && ({ ...previous, items: previous.items.filter(chat => chat.id !== current) }));
              }
              start();
              if (current && !localChat) await loadChats(1);
            })}>Limpar e excluir</Button>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>Cancelar</Button>
          </div>}
          {selectedChat && <details className="saints-chat-conversation-actions"><summary>Organizar conversa</summary>
            <div className="sa-actions">
              <Button variant="secondary" disabled={locked} onClick={() => setNewTitle(selectedChat.title)}>Renomear</Button>
              {(localChat || profile) && <>
                <Button variant="secondary" disabled={locked} onClick={() => void withHistory(() =>
                  editChat(selectedChat.id, { favorite: !selectedChat.favorite }))}>{selectedChat.favorite ? "Remover favorito" : "Favoritar"}</Button>
                <Button variant="secondary" disabled={locked} onClick={() => void withHistory(async () => {
                  await editChat(selectedChat.id, { archived: !selectedChat.archived });
                  start();
                })}>{selectedChat.archived ? "Restaurar" : "Arquivar"}</Button>
              </>}
            </div>
            {newTitle !== null && <form className="sa-form" onSubmit={event => {
              event.preventDefault();
              if (newTitle.trim()) void withHistory(() => editChat(selectedChat.id, { title: newTitle.trim() }));
            }}>
              <label>Título da conversa<input className="sa-input" value={newTitle} onChange={event => setNewTitle(event.target.value)} maxLength={100} required/></label>
              <Button type="submit" variant="secondary" disabled={locked}>Salvar título</Button>
            </form>}
          </details>}
          {current && projects.length > 0 && <label className="saints-chat-project-select">Projeto desta conversa
            <select className="sa-input" value={projectOf(allChats.find(chat=>chat.id===current) ?? {id:current,title:""}) ?? ""} disabled={locked} onChange={event => {
              const target = event.target.value;
              void withHistory(() => assignProject(current,target));
            }}><option value="">Sem projeto</option>{(remoteProjects && !localChat ? remoteProjects : projects).map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select>
          </label>}
        </div>}
        {fresh && <div className="saints-chat-empty">
          <span className="saints-chat-mark"><Signature chromeMark symbolOnly/></span>
          <h2 id="saints-chat-title">O que você quer resolver hoje?</h2>
          <p>{localOnly ? "Consulte a base de ajuda da Saints." : "Converse, organize ideias ou planeje o próximo passo."}</p>
        </div>}
        {hasMessages && current && <Button variant="secondary" disabled={locked} onClick={() => void withHistory(() => openChat(current, messagePage + 1))}>Carregar mensagens anteriores</Button>}
        <div className="saints-chat-messages" role="log" aria-label="Mensagens da conversa" aria-live={localOnly ? "polite" : "off"}>
          {messages.map(turn => <article className={"saints-chat-turn " + turn.role} key={turn.id}>
            <strong>{turn.role === "user" ? "Você" : "Saints IA"}</strong>
            {turn.role === "assistant" ? <>
              <ReactMarkdown skipHtml unwrapDisallowed allowedElements={["p","em","strong","ul","ol","li","blockquote","h1","h2","h3","pre","code","hr","br"]}>{turn.content}</ReactMarkdown>
              <Button variant="secondary" className="sa-compact-action" disabled={working} onClick={async () => {
                try { await navigator.clipboard.writeText(turn.content); setPhase("Resposta copiada."); }
                catch { setError("Não foi possível copiar. Selecione o texto para copiar."); }
              }}><Copy size={14} aria-hidden="true"/> Copiar resposta</Button>
              {turn.next && <Link prefetch={false} className="button secondary sa-compact-action" href={links[turn.next][1]}>{links[turn.next][0]}</Link>}
              {!localOnly && messages.at(-1)?.id === turn.id && lastQuestion?.role === "user" && <Button
                variant="secondary" className="sa-compact-action" disabled={locked || Boolean(current && !localChat && !preferences.history_enabled)}
                title="Gera uma nova resposta e mantém a anterior"
                onClick={() => void sendMessage(lastQuestion.content)}>Gerar outra resposta</Button>}
              {profile && current && !localChat && turn.turn_id && <div className="sa-actions" role="group" aria-label="Avaliar resposta">
                {[true, false].map(useful => <Button key={String(useful)} variant="secondary" className="sa-compact-action"
                  disabled={locked} aria-pressed={rated[turn.turn_id ?? ""] === useful} onClick={() => void withHistory(async () => {
                    await request("conversations/" + current + "/feedback", {
                      method:"POST", headers:{"Content-Type":"application/json"},
                      body: JSON.stringify({turn_id:turn.turn_id, useful}),
                    });
                    const turnId = turn.turn_id;
                    if (turnId) setRated(previous => ({ ...previous, [turnId]: useful }));
                    setPhase("Avaliação salva.");
                  })}>{useful ? "Útil" : "Pouco útil"}</Button>)}
              </div>}
            </> : <p className="sa-pre">{turn.content}</p>}
          </article>)}
          <div ref={latest}/>
        </div>
        <form className="saints-chat-composer" onSubmit={send}>
          <div className="saints-chat-input-row">
            <div className="saints-chat-input">
              <label htmlFor="saints-chat-message">Sua mensagem</label>
              <textarea id="saints-chat-message" aria-label={localOnly ? "Sua pergunta" : undefined} ref={composer} rows={2} value={message} maxLength={localOnly ? 500 : 8000}
                onChange={event => setMessage(event.target.value)} onKeyDown={event => {
                  if (event.key !== "Enter" || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey || event.nativeEvent.isComposing) return;
                  event.preventDefault();
                  if (canSend && !event.repeat) event.currentTarget.form?.requestSubmit();
                }} placeholder="Escreva sua mensagem" disabled={working} required/>
            </div>
            <div className="saints-chat-send">
              {!localOnly && <div className="saints-chat-selects">
                <label>Assistência <select value={mode} onChange={event => setMode(event.target.value as typeof mode)} disabled={locked}>
                  <option value="">{profile ? "Preferências" : "Padrão"}</option>
                  {Object.entries(modes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select></label>
                <label>Esforço <select value={effort} disabled={locked}
                  onChange={event => setEffort(event.target.value as keyof typeof efforts)}>
                  {Object.entries(efforts).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select></label>
              </div>}
              {working ? <Button variant="secondary" onClick={event => { event.preventDefault(); active.current?.abort(); }}><Square size={14} aria-hidden="true"/> {transport === "json" ? "Parar de esperar" : "Interromper"}</Button>
                : <Button type="submit" aria-keyshortcuts="Enter" aria-describedby={localOnly ? undefined : "saints-chat-privacy"} disabled={!canSend}><ArrowUp size={16} aria-hidden="true"/> Enviar</Button>}
            </div>
          </div>
          {!localOnly && <p id="saints-chat-privacy" className="saints-chat-privacy">Ao enviar, um serviço externo de IA processa a mensagem e pode usá-la para melhorar seus serviços. Use exemplos fictícios e retire dados pessoais ou confidenciais.</p>}
          <details className="saints-chat-context"><summary>Opções da conversa</summary>
            {fresh && <Checkbox checked={temporary} onChange={event => setTemporary(event.target.checked)} disabled={locked}>Conversa temporária</Checkbox>}
            {!localOnly && <Checkbox checked={includeAgenda} onChange={event => setIncludeAgenda(event.target.checked)} disabled={working}>Incluir somente os totais da minha agenda</Checkbox>}
          </details>
          {current && !localChat && !preferences.history_enabled && <p>Para continuar este histórico, ative o salvamento ou abra um novo chat.</p>}
          <p className="saints-chat-status" role="status" aria-live="polite">{phase}</p>
          {error && <p role="alert">{error}</p>}
        </form>
        {fresh && <div className="saints-chat-starters">
          <div className="saints-chat-suggestions">{guidance.map(({ question, title }) =>
            <button type="button" key={question} title={question} disabled={locked} onClick={() => { setMessage(question); composer.current?.focus(); }}>{title}<ArrowUpRight size={14} aria-hidden="true"/></button>
          )}</div>
        </div>}
        </div>
      </section>
    </div>
    <details className="sa-card saints-chat-offer" open={actionsExpanded} onToggle={event => setActionsExpanded(event.currentTarget.open)}><summary>Ações da Saints</summary>{actions}</details>
    {!contextual && <details className="sa-card saints-chat-offer"><summary>Preparar uma proposta a partir de um orçamento</summary>{offer}</details>}
  </div>;
}
