"use client";

import { useState, type FormEvent } from "react";
import { Button, Checkbox } from "@/components/ui/controls";

export const modes = {
  assistant: "Assistente", focus: "Foco", strategist: "Estratégia",
  creator: "Criação", analyst: "Análise", executive: "Executivo",
} as const;
const languages = { auto: "Idioma da conversa", "pt-BR": "Português", en: "Inglês", es: "Espanhol" };
const tones = { natural: "Natural", formal: "Formal", direct: "Direto" };
const details = { brief: "Breve", balanced: "Equilibrado", detailed: "Detalhado" };
const categories = { preference: "Preferência", objective: "Objetivo", procedure: "Procedimento", project: "Projeto" };

export type Profile = {
  mode: keyof typeof modes;
  language: keyof typeof languages;
  tone: keyof typeof tones;
  detail: keyof typeof details;
  memory_enabled: boolean;
};
type Memory = { id: string; content: string; category: keyof typeof categories; project_id: string | null };
type Project = { id: string; title: string };
type RequestData = <T>(path: string, options?: RequestInit) => Promise<T>;
const json = (method: "POST" | "PATCH", payload: object): RequestInit => ({
  method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
});
const options = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>);

export function AssistantPreferences({ profile, onChange, request, projects, disabled }: {
  profile: Profile; onChange: (profile: Profile) => void; request: RequestData; projects: Project[]; disabled: boolean;
}) {
  const [draft, setDraft] = useState(profile);
  const [memories, setMemories] = useState<Memory[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [category, setCategory] = useState<Memory["category"]>("preference");
  const [project, setProject] = useState("");
  const [content, setContent] = useState("");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Memory | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const locked = busy || disabled;

  async function load(next = 1) {
    const result = await request<{ items: Memory[]; has_more: boolean }>("ai/memory?page=" + next);
    setMemories(previous => next === 1 ? result.items : [...previous, ...result.items]);
    setHasMore(result.has_more);
    setPage(next);
    setLoaded(true);
  }

  async function run(action: () => Promise<void>, success = "") {
    setBusy(true);
    setError("");
    setFeedback("");
    try { await action(); setFeedback(success); }
    catch (reason) { setError((reason as Error).message); }
    finally { setBusy(false); }
  }

  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(async () => onChange(await request<Profile>("ai/profile", json("PATCH", draft))), "Preferências salvas.");
  }

  function saveMemory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(async () => {
      if (editing) {
        await request("ai/memory/" + editing.id, json("PATCH", { content: editing.content }));
        setEditing(null);
      } else {
        await request("ai/memory", json("POST", { content, category, project_id: category === "project" ? project : null }));
        setContent("");
      }
      await load();
    }, "Memória salva.");
  }

  return <details className="saints-chat-prefs">
    <summary>Personalização e memórias</summary>
    <form className="sa-form" onSubmit={saveProfile}>
      <label>Perfil de assistência<select value={draft.mode} disabled={locked}
        onChange={event => setDraft({ ...draft, mode: event.target.value as Profile["mode"] })}>{options(modes)}</select></label>
      <label>Idioma<select value={draft.language} disabled={locked}
        onChange={event => setDraft({ ...draft, language: event.target.value as Profile["language"] })}>{options(languages)}</select></label>
      <label>Tom<select value={draft.tone} disabled={locked}
        onChange={event => setDraft({ ...draft, tone: event.target.value as Profile["tone"] })}>{options(tones)}</select></label>
      <label>Detalhamento<select value={draft.detail} disabled={locked}
        onChange={event => setDraft({ ...draft, detail: event.target.value as Profile["detail"] })}>{options(details)}</select></label>
      <Checkbox checked={draft.memory_enabled} disabled={locked}
        onChange={event => setDraft({ ...draft, memory_enabled: event.target.checked })}>Usar memórias salvas</Checkbox>
      <Button variant="secondary" type="submit" disabled={locked}>Salvar preferências</Button>
    </form>
    <p>As memórias são adicionadas por você. Desativar o uso mantém as notas disponíveis para edição e exclusão.</p>
    {!loaded && <Button variant="secondary" disabled={locked} onClick={() => void run(() => load())}>Abrir memórias</Button>}
    {loaded && <>
      <label className="saints-chat-search">Buscar memórias carregadas<input type="search" value={search}
        onChange={event => setSearch(event.target.value)}/></label>
      <ul className="saints-chat-memories" aria-label="Memórias salvas">
        {memories.filter(item => item.content.toLocaleLowerCase("pt-BR").includes(search.trim().toLocaleLowerCase("pt-BR"))).map(item => (
          <li key={item.id}>
            <strong>{item.project_id ? projects.find(current => current.id === item.project_id)?.title ?? "Projeto" : categories[item.category]}</strong>
            <p className="sa-pre">{item.content}</p>
            <Button variant="secondary" disabled={locked} onClick={() => { setRemoving(null); setEditing(item); }}>Editar</Button>
            <Button variant="secondary" disabled={locked} onClick={() => setRemoving(item.id)}>Excluir</Button>
            {removing === item.id && <div className="sa-actions">
              <Button variant="secondary" disabled={locked} onClick={() => void run(async () => {
                await request("ai/memory/" + item.id, { method: "DELETE" });
                setRemoving(null);
                setEditing(previous => previous?.id === item.id ? null : previous);
                await load();
              }, "Memória excluída.")}>Confirmar exclusão</Button>
              <Button variant="secondary" disabled={locked} onClick={() => setRemoving(null)}>Cancelar</Button>
            </div>}
          </li>
        ))}
      </ul>
      {memories.length === 0 && <p>Nenhuma memória salva.</p>}
      {hasMore && <Button variant="secondary" disabled={locked} onClick={() => void run(() => load(page + 1))}>Ver mais memórias</Button>}
      {(profile.memory_enabled || editing) && <form className="sa-form" onSubmit={saveMemory}>
        {!editing && <label>Categoria<select value={category} disabled={locked} onChange={event => {
          setCategory(event.target.value as Memory["category"]); setProject("");
        }}>{options(projects.length ? categories : { preference: "Preferência", objective: "Objetivo", procedure: "Procedimento" })}</select></label>}
        {!editing && category === "project" && <label>Projeto<select value={project} required disabled={locked}
          onChange={event => setProject(event.target.value)}>
          <option value="">Escolha um projeto</option>{projects.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select></label>}
        <label>{editing ? "Editar memória" : "Nova memória"}<textarea maxLength={500} required disabled={locked}
          value={editing?.content ?? content} onChange={event => editing
            ? setEditing({ ...editing, content: event.target.value }) : setContent(event.target.value)}/></label>
        <Button variant="secondary" type="submit" disabled={locked}>{editing ? "Salvar alteração" : "Guardar memória"}</Button>
        {editing && <Button variant="secondary" disabled={locked} onClick={() => setEditing(null)}>Cancelar edição</Button>}
      </form>}
    </>}
    {feedback && <p role="status">{feedback}</p>}
    {error && <p role="alert">{error}</p>}
  </details>;
}
