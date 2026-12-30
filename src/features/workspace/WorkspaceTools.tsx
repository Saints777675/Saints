"use client";

import { createContext, useContext, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Bell, PanelLeft, Plus, Search, Star, X } from "lucide-react";
import { Button } from "@/components/ui/controls";
import { BudgetStart } from "@/features/crm/BudgetStart";
import { workspaceTimeZone } from "@/features/crm/follow-ups";
import { connectionStatusMaxAgeMs, type ConnectionStatus } from "./connection-status";
import { automotiveCommands, automotiveSearchKinds, canOpenWorkspaceSettings, commandModules, commands, defaultPreferences, legacySearchKinds, moduleTitle, moduleUrl, opportunityUrl, searchLabels, searchRecordUrl, workspacePath,
  type CommandModule, type NotificationItem, type PreferenceRecord, type SearchItem, type SearchKind, type WorkspaceChoice,
  type WorkspacePreferences } from "./command-catalog";

type Mode = "command" | "create" | "notifications" | "preferences";
const names:Record<Mode,string> = {command:"Saints Command",create:"Criar registro",notifications:"Notificações",preferences:"Preferências do espaço"};
const notifications:Record<string,string> = {
  complete:"Retorno concluído",reschedule:"Retorno reagendado",won:"Negociação ganha",lost:"Negociação perdida",reopen:"Negociação reaberta",
};
type Page<T> = {items:T[];hasMore:boolean};

async function request<T>(org:string, query?:URLSearchParams, options?:RequestInit):Promise<T> {
  const response = await fetch(`/api/v1/organizations/${org}/workspace${query ? `?${query}` : ""}`,{cache:"no-store",...options});
  if (!response.ok) throw new Error(response.status===409 ? "As preferências mudaram em outra aba. Abra o painel novamente." : "O espaço está indisponível. Tente novamente.");
  return (await response.json()).data as T;
}

function patch<T>(org:string, body:object) {
  return request<T>(org,undefined,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
}

type WorkspaceOption = WorkspaceChoice & {timeZone?:string};
const WorkspaceContext = createContext<{active:WorkspaceOption; preferences:WorkspacePreferences}|null>(null);
export const useWorkspaceNavigation = () => useContext(WorkspaceContext);
export function WorkspaceAccountLink({displayName}:{displayName:string}) {
  const {active} = useWorkspaceNavigation() ?? {};
  if (!canOpenWorkspaceSettings(active)) return null;
  const href=active?.plan==="pro"?"/app/settings":"/app/settings/workspace";
  return <Link prefetch={false} href={workspacePath(href,active?.id)} title="Configurações de conta" aria-label="Configurações de conta" className="avatar">{Array.from(displayName.trim())[0]?.toUpperCase()}</Link>;
}
export function WorkspaceSignOut({children}:{children:ReactNode}) {
  const active=useWorkspaceNavigation()?.active;
  const path=usePathname();
  return active?.plan!=="pro"&&(path==="/app/settings"||path==="/app/settings/workspace") ? null : children;
}
export function WorkspaceTitle({fallback}:{fallback:string}) {
  return <strong>{useWorkspaceNavigation()?.active.name ?? fallback}</strong>;
}

const connectionLabels = {connected:"Conectado",disconnected:"Desconectado",unknown:"Status a confirmar"};
const unconfirmedConnection: ConnectionStatus = {status:"unknown",checkedAt:null,simulated:false};

function formatConnectionCheck(checkedAt: string, timeZone: string) {
  const format = {dateStyle:"short",timeStyle:"short"} as const;
  const date = new Date(checkedAt);
  try {
    return new Intl.DateTimeFormat("pt-BR",{...format,timeZone}).format(date);
  } catch {
    return new Intl.DateTimeFormat("pt-BR",{...format,timeZone:workspaceTimeZone}).format(date);
  }
}

export function WorkspaceConnection() {
  const active = useWorkspaceNavigation()?.active;
  const organizationId = active?.id;
  const timeZone = active?.timeZone ?? workspaceTimeZone;
  const [connection,setConnection] = useState(unconfirmedConnection);

  useEffect(()=>{
    if (!organizationId) return;
    const abort = new AbortController();
    let loading = false;
    let expiration: number | undefined;

    function markUnconfirmed() {
      setConnection(previous=>previous.status === "unknown" ? previous : {...previous,status:"unknown"});
    }

    async function refresh() {
      if (loading || abort.signal.aborted || document.visibilityState === "hidden") return;
      loading = true;
      try {
        const response = await fetch(`/api/v1/organizations/${organizationId}/connection-monitor`, {
          cache:"no-store",
          signal:AbortSignal.any([abort.signal, AbortSignal.timeout(9000)]),
        });
        if (!response.ok) throw new Error("Status indisponível.");
        const {data}: {data?:ConnectionStatus} = await response.json();
        if (abort.signal.aborted) return;
        if (!data || !Object.hasOwn(connectionLabels,data.status) || typeof data.simulated !== "boolean"
          || (data.checkedAt !== null && !Number.isFinite(Date.parse(data.checkedAt)))) {
          throw new Error("Status indisponível.");
        }
        const age = data.checkedAt ? Math.abs(Date.now() - Date.parse(data.checkedAt)) : Infinity;
        const freshness = connectionStatusMaxAgeMs - age;
        window.clearTimeout(expiration);
        setConnection(freshness > 0 ? data : {...data,status:"unknown"});
        if (freshness > 0 && data.status !== "unknown") expiration = window.setTimeout(markUnconfirmed,freshness);
      } catch {
        if (!abort.signal.aborted) markUnconfirmed();
      } finally {
        loading = false;
      }
    }

    void refresh();
    const interval = window.setInterval(refresh,30_000);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{
      abort.abort();
      window.clearInterval(interval);
      window.clearTimeout(expiration);
      document.removeEventListener("visibilitychange",refresh);
    };
  },[organizationId]);

  return <section className="workspace-connection" aria-label="Conexão do WhatsApp" data-status={connection.status}>
    <div className="workspace-connection-summary">
      <span>WhatsApp</span>
      <span className="workspace-connection-status" role="status">
        <span className="workspace-connection-dot" aria-hidden="true"/>
        {connectionLabels[connection.status]}
      </span>
      {connection.simulated && <span className="workspace-connection-simulated">Simulado</span>}
      <span className="workspace-connection-time">{connection.checkedAt
        ? <>Última verificação: <time dateTime={connection.checkedAt}>{formatConnectionCheck(connection.checkedAt,timeZone)}</time></>
        : "Nenhuma verificação registrada"}</span>
    </div>
    <details className="workspace-connection-help">
      <summary>Como reconectar</summary>
      <p>{connection.simulated
        ? "Simule a reconexão no ambiente de testes e aguarde a próxima verificação."
        : "Confirme ou reconecte a sessão no painel do seu provedor de WhatsApp e aguarde a próxima verificação."}</p>
    </details>
  </section>;
}

export function WorkspaceToolsProvider({choices,initial,children}:{choices:WorkspaceOption[];initial?:string;children:ReactNode}) {
  const org = useSearchParams().get("organization") ?? initial;
  const active = choices.find(item=>item.id===org) ?? choices.find(item=>item.id===initial);
  return active ? <WorkspaceState key={active.id} active={active} choices={choices}>{children}</WorkspaceState> : children;
}

const ToolbarContext = createContext<ReactNode>(null);
export function WorkspaceToolbar() { return useContext(ToolbarContext); }

function WorkspaceState({active,choices,children}:{active:WorkspaceOption;choices:WorkspaceOption[];children:ReactNode}) {
  const automotive=active.segment==="estetica_automotiva";
  const essential=!automotive && active.plan!=="pro";
  const [record,setRecord] = useState<PreferenceRecord>({revision:0,preferences:defaultPreferences});
  const [mode,setMode] = useState<Mode|null>(null);
  const [issue,setIssue] = useState("");
  const [busy,setBusy] = useState(false);
  const [ready,setReady] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const [dialogOrigin,setDialogOrigin] = useState<{button:HTMLElement|null;path:string}|null>(null);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(()=>{
    if (essential || automotive) return;
    const abort = new AbortController();
    request<PreferenceRecord>(active.id,undefined,{signal:abort.signal}).then(value=>{
      if (!abort.signal.aborted) {setRecord(value);setReady(true);}
    }).catch(()=>undefined);
    return ()=>abort.abort();
  },[active.id,essential,automotive]);

  useEffect(()=>{
    if (dialogOrigin && pathname!==dialogOrigin.path) dialog.current?.close();
  },[pathname,dialogOrigin]);

  useEffect(()=>{
    if (mode && dialog.current && !dialog.current.open) dialog.current.showModal();
    if (mode==="command") dialog.current?.querySelector<HTMLInputElement>("input[type=search]")?.focus();
  },[mode]);

  useEffect(()=>{
    if (essential) return;
    function shortcuts(event:globalThis.KeyboardEvent) {
      if (event.isComposing || event.repeat || event.altKey || event.shiftKey || !(event.metaKey || event.ctrlKey) || event.key.toLowerCase()!=="k") return;
      if (document.querySelector("dialog[open]")) return;
      event.preventDefault();
      setDialogOrigin({button:document.activeElement instanceof HTMLElement?document.activeElement:null,path:window.location.pathname});
      setIssue("");setMode("command");
    }
    window.addEventListener("keydown",shortcuts);
    return ()=>window.removeEventListener("keydown",shortcuts);
  },[essential]);

  async function save(update:Partial<WorkspacePreferences>) {
    if (!ready || busy) return;
    setBusy(true);setIssue("");
    try { setRecord(await patch<PreferenceRecord>(active.id,{action:"preferences",revision:record.revision,preferences:{...record.preferences,...update}})); }
    catch (error) { setIssue((error as Error).message); }
    finally { setBusy(false); }
  }

  const preferences = record.preferences;
  const icons = {command:Search,create:Plus,notifications:Bell,preferences:PanelLeft};
  const toolbarItems = automotive
    ? (["command"] as const)
    : essential
      ? ([] as const)
      : (["command","create","notifications","preferences"] as const).filter(item=>item!=="create" || active.role!=="viewer");
  const toolbar = <div className="workspace-tools">
    {choices.length>1 && <label className="workspace-picker"><span className="sr-only">Workspace ativo</span>
      <select value={active.id} disabled={busy} onChange={async event=>{
        const id=event.target.value;
        setBusy(true);setIssue("");
        try {await patch(id,{action:"activate"});router.push(workspacePath("/app",id));router.refresh();}
        catch (error) {setIssue((error as Error).message);setBusy(false);}
      }}>{choices.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select>
    </label>}
    {toolbarItems.filter(item => item !== "command").map(item=>{
      const Icon=icons[item];
      const label=item==="command"?"Buscar no espaço":names[item];
      return <Button key={item} variant="secondary" aria-label={label} aria-haspopup="dialog" aria-keyshortcuts={item==="command"?"Control+K Meta+K":undefined}
        title={label} className="workspace-tool" onClick={event=>{
          setDialogOrigin({button:event.currentTarget,path:pathname});
          setIssue("");
          setMode(item);
          if (item==="preferences"&&!busy) {
            request<PreferenceRecord>(active.id).then(value=>{setRecord(value);setReady(true);}).catch(()=>setReady(false));
          }
        }}><Icon size={17} aria-hidden="true"/>{item==="command"&&<span>Buscar</span>}</Button>;
    })}
    {!mode && issue && <p role="alert">{issue}</p>}
  </div>;
  return <WorkspaceContext.Provider value={{active,preferences}}><ToolbarContext.Provider value={essential&&choices.length<2?null:toolbar}>
    {children}
    <dialog ref={dialog} className="workspace-dialog" aria-labelledby="workspace-dialog-title" onClose={()=>{setMode(null);dialogOrigin?.button?.focus();}}>
      {mode&&<>
        <div className="workspace-dialog-heading"><h2 id="workspace-dialog-title">{names[mode]}</h2>
          <Button variant="secondary" aria-label="Fechar painel" className="workspace-tool" onClick={()=>dialog.current?.close()}><X size={17} aria-hidden="true"/></Button></div>
        {mode==="command" && <CommandPalette org={active} preferences={preferences} close={()=>dialog.current?.close()}
          recordRecent={module=>{if (!automotive && preferences.recent[0]!==module) void save({recent:[module,...preferences.recent.filter(item=>item!==module)].slice(0,5)});}}/>}
        {mode==="create" && <BudgetStart organization={active.id}/>}
        {mode==="notifications" && <WorkspaceNotifications org={active.id} muted={preferences.muteCommercial} close={()=>dialog.current?.close()}/>}
        {mode==="preferences" && <div className="sa-form workspace-preferences">
          {!ready && <p role="status">O salvamento de preferências está indisponível neste ambiente.</p>}
          <fieldset disabled={!ready||busy}><legend>Navegação</legend>
            <label className="checkbox"><input type="checkbox" checked={preferences.collapsed} onChange={event=>void save({collapsed:event.target.checked})}/> Recolher a navegação no computador</label>
            <label>Filtro inicial da busca<select value={preferences.searchKind} onChange={event=>void save({searchKind:event.target.value as SearchKind})}>
              {legacySearchKinds.map(kind=><option key={kind} value={kind}>{searchLabels[kind]}</option>)}
            </select></label>
            <div className="workspace-preference-list">{commandModules.filter(module=>module!=="today").map(module=><div key={module}>
              <label className="checkbox"><input type="checkbox" checked={!preferences.hidden.includes(module)} onChange={event=>void save({hidden:flip(preferences.hidden,module,!event.target.checked)})}/> {moduleTitle(module)}</label>
              <Button type="button" variant="secondary" aria-pressed={preferences.favorites.includes(module)} aria-label={`Favoritar ${moduleTitle(module)}`}
                className="workspace-tool" onClick={()=>void save({favorites:flip(preferences.favorites,module,!preferences.favorites.includes(module))})}><Star size={16} aria-hidden="true"/></Button>
            </div>)}</div>
          </fieldset>
          <fieldset disabled={!ready||busy}><legend>Notificações</legend>
            <label className="checkbox"><input type="checkbox" checked={!preferences.muteCommercial} onChange={event=>void save({muteCommercial:!event.target.checked})}/> Mostrar atividades comerciais</label>
          </fieldset>
          <p role="status">{busy?"Salvando…":ready&&record.revision>0?"Preferências salvas.":""}</p>
        </div>}
        {issue&&<p role="alert">{issue}</p>}
      </>}
    </dialog>
  </ToolbarContext.Provider></WorkspaceContext.Provider>;
}

function flip(items:CommandModule[], item:CommandModule, add:boolean) {
  return add ? [...new Set([...items,item])] : items.filter(value=>value!==item);
}

function CommandPalette({org,preferences,close,recordRecent}:{org:WorkspaceChoice;preferences:WorkspacePreferences;close:()=>void;recordRecent:(module:CommandModule)=>void}) {
  const isAutomotive = org.segment === "estetica_automotiva";
  const availableKinds = isAutomotive ? automotiveSearchKinds : legacySearchKinds;
  const [input,setInput] = useState("");
  const [kind,setKind] = useState<SearchKind>(isAutomotive ? "all" : preferences.searchKind);
  const [page,setPage] = useState(0);
  const [result,setResult] = useState<{key:string;data?:Page<SearchItem>;error?:string}|null>(null);
  const query = input.trim();
  const key = `${kind}:${page}:${query}`;
  const current = result?.key===key ? result : null;

  useEffect(()=>{
    if (query.length<2) return;
    const abort=new AbortController();
    const timer=window.setTimeout(()=>{
      request<Page<SearchItem>>(org.id,undefined,{signal:abort.signal,method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({term:query,kind,page})})
        .then(data=>{if(!abort.signal.aborted)setResult({key,data});})
        .catch(()=>{if(!abort.signal.aborted)setResult({key,error:"A busca ficou indisponível. Tente novamente."});});
    },220);
    return ()=>{window.clearTimeout(timer);abort.abort();};
  },[org.id,query,kind,page,key]);

  function navigate(event:KeyboardEvent<HTMLDivElement>) {
    if (!["ArrowDown","ArrowUp"].includes(event.key) || (event.target as HTMLElement).matches("select")) return;
    const options = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("[data-command-option], .workspace-command-create button:not([disabled])"));
    if (!options.length) return;
    event.preventDefault();
    const direction=event.key==="ArrowDown"?1:-1;
    const index=options.indexOf(document.activeElement as HTMLElement);
    options[index<0?(direction===1?0:options.length-1):(index+direction+options.length)%options.length]?.focus();
  }

  const normalize = (value:string)=>value.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
  const kindLabel = (value:SearchKind)=>isAutomotive && value==="customer"?"Clientes":searchLabels[value];
  const foundLegacy = isAutomotive
    ? []
    : commands.filter(command=>kind==="all" && (command.permission==="read"||org.role!=="viewer") && normalize(command.description).includes(normalize(query)));
  const foundAutomotive = isAutomotive
    ? automotiveCommands.filter(command=>
        kind==="all" &&
        (command.permission==="read"
          || (command.permission==="settings" && canOpenWorkspaceSettings(org))
          || (command.permission==="write" && org.role!=="viewer")) &&
        normalize(command.description).includes(normalize(query)))
    : [];
  const searchLabel = query.length<2
    ? (isAutomotive
        ? "Busque por cliente, placa (com ou sem hífen), veículo ou orçamento."
        : "Busque pelo nome de um orçamento, lead, contato ou documento.")
    : "";
  return <div className="workspace-command" onKeyDown={navigate}>
    <label className="sr-only" htmlFor="workspace-query">Buscar comandos e registros</label>
    <input id="workspace-query" type="search" className="sa-input" value={input} maxLength={80}
      placeholder={isAutomotive ? "Buscar cliente, placa, veículo ou orçamento…" : "Buscar no espaço…"}
      onChange={event=>{setInput(event.target.value);setPage(0);}} onKeyDown={event=>{
        if (event.key!=="Enter" || event.nativeEvent.isComposing) return;
        event.preventDefault();
        event.currentTarget.closest(".workspace-command")?.querySelector<HTMLElement>("[data-command-option], .workspace-command-create button:not([disabled])")?.click();
      }}/>
    <label className="workspace-picker">Tipo de resultado<select value={kind} onChange={event=>{setKind(event.target.value as SearchKind);setPage(0);}}>
      {availableKinds.map(value=><option key={value} value={value}>{kindLabel(value)}</option>)}
    </select></label>
    {searchLabel&&<p>{searchLabel}</p>}
    {!isAutomotive && !query && ([['Favoritos',preferences.favorites],['Recentes',preferences.recent]] as const).map(([label,items])=>items.length>0&&<section key={label} aria-label={label}><h3>{label}</h3>
      {items.map(module=><Link data-command-option key={module} href={workspacePath(moduleUrl(module),org.id)} prefetch={false} onClick={()=>{recordRecent(module);close();}}>{moduleTitle(module)}</Link>)}</section>)}
    {foundAutomotive.length>0 && <section aria-label="Comandos"><h3>Comandos</h3>{foundAutomotive.map(command=>
      <Link data-command-option key={command.id} href={workspacePath(command.href,org.id)} prefetch={false} onClick={close}>{command.description}</Link>)}</section>}
    {foundLegacy.length>0 && <section aria-label="Comandos"><h3>Comandos</h3>{foundLegacy.map(command=>command.id==="create-budget"?
      <div className="workspace-command-create" key={command.id}><BudgetStart organization={org.id}/></div>:
      <Link data-command-option key={command.id} href={workspacePath(command.href,org.id)} prefetch={false} onClick={()=>{recordRecent(command.id);close();}}>{command.description}</Link>)}</section>}
    {query.length>=2 && <section aria-label="Resultados do workspace" aria-busy={!current}>
      <h3>Registros</h3>
      <p role="status">{current?.error ?? (!current ? "Buscando…" : current.data?.items.length===0 ? "Nenhum registro encontrado." : "")}</p>
      {current?.data?.items.map(item=><Link data-command-option key={`${item.kind}:${item.resource_id}`} prefetch={false}
        href={searchRecordUrl(org.id,item)}
        onClick={()=>{if (!isAutomotive) recordRecent(item.model_id?"crm":"sales");close();}}>{item.title}<small>{kindLabel(item.kind)}</small></Link>)}
      {(page>0||current?.data?.hasMore)&&<div className="sa-actions">
        {page>0&&<Button variant="secondary" onClick={()=>setPage(page-1)}>Página anterior</Button>}
        {current?.data?.hasMore&&<Button variant="secondary" onClick={()=>setPage(page+1)}>Próxima página</Button>}
      </div>}
    </section>}
  </div>;
}

function WorkspaceNotifications({org,muted,close}:{org:string;muted:boolean;close:()=>void}) {
  const [filter,setFilter] = useState("all");
  const [page,setPage] = useState(0);
  const [refresh,setRefresh] = useState(0);
  type Notifications = Page<NotificationItem>&{reminders?:{id:string;name:string;next_contact:string}[]};
  const [items,setItems] = useState<Notifications|null>(null);
  const [issue,setIssue] = useState("");
  const [busy,setBusy] = useState(false);

  useEffect(()=>{
    if (muted) return;
    const abort = new AbortController();
    request<Notifications>(org,new URLSearchParams({notifications:filter,page:String(page)}),{signal:abort.signal})
      .then(result=>{if(!abort.signal.aborted)setItems(result);}).catch(()=>{if(!abort.signal.aborted)setIssue("As notificações estão indisponíveis.");});
    return ()=>abort.abort();
  },[org,filter,page,refresh,muted]);

  async function mark(id?:string) {
    setBusy(true);setIssue("");
    try {await patch(org,{action:"read",id});setItems(null);setPage(0);setRefresh(value=>value+1);}
    catch {setIssue("Não foi possível marcar a notificação como lida.");}
    finally {setBusy(false);}
  }

  if (muted) return <p>As atividades comerciais estão ocultas pelas preferências deste espaço.</p>;
  return <div className="workspace-command">
    <label className="workspace-picker">Exibir<select value={filter} onChange={event=>{setFilter(event.target.value);setPage(0);setItems(null);setIssue("");}}>
      <option value="all">Todas</option><option value="unread">Não lidas</option>
    </select></label>
    <Button variant="secondary" disabled={busy||!items?.items.length} onClick={()=>void mark()}>Marcar todas como lidas</Button>
    <p role="status">{issue||(!items?"Carregando notificações…":items.items.length===0?"Nenhuma notificação neste filtro.":"")}</p>
    {items?.items.map(item=><div className="workspace-notification" key={item.event_id}>
      <Link prefetch={false} href={opportunityUrl(org,item.crm_follow_up_events.crm_id,item.crm_follow_up_events.opportunity_id)} onClick={close}>
        {notifications[item.crm_follow_up_events.kind]} <small>{item.read_at?"Lida":"Não lida"}</small>
      </Link>
      {!item.read_at&&<Button variant="secondary" disabled={busy} onClick={()=>void mark(item.event_id)}>Marcar como lida</Button>}
    </div>)}
    {Boolean(items?.reminders?.length)&&<section aria-label="Retornos pendentes de leads"><h3>Seus retornos pendentes</h3>{items?.reminders?.map(reminder=><Link key={reminder.id} prefetch={false} href={searchRecordUrl(org,{kind:"lead",resource_id:reminder.id,model_id:null,title:reminder.name})} onClick={close}>{reminder.name}<small>{reminder.next_contact.split("-").reverse().join("/")}</small></Link>)}</section>}
    <div className="sa-actions">
      {page>0&&<Button variant="secondary" onClick={()=>{setItems(null);setPage(page-1);}}>Página anterior</Button>}
      {items?.hasMore&&<Button variant="secondary" onClick={()=>{setItems(null);setPage(page+1);}}>Próxima página</Button>}
    </div>
  </div>;
}
