import { tools } from "./catalog";

export const commandModules = ["today", "crm", "assistant", "settings", "plans", "feedback", "help"] as const;
export type CommandModule = typeof commandModules[number];
export const moduleTitle = (module: CommandModule) => tools.find(([,section]) => section === (module === "today" ? "" : module))?.[0] ?? module;
export const moduleUrl = (module: CommandModule) => module === "today" ? "/app" : `/app/${module}`;
export const searchKinds = ["all", "budget", "contact", "model", "offer"] as const;
export const searchLabels = {all:"Tudo",budget:"Orçamentos",contact:"Contatos dos pedidos",model:"Modelos de CRM",offer:"Propostas"};
export type SearchKind = typeof searchKinds[number];
export type WorkspaceChoice = { id:string; name:string; role:"owner"|"admin"|"member"|"viewer" };
export type WorkspacePreferences = { favorites:CommandModule[]; recent:CommandModule[]; hidden:CommandModule[]; collapsed:boolean; muteCommercial:boolean; searchKind:SearchKind };
export type PreferenceRecord = { revision:number; preferences:WorkspacePreferences };
export type SearchItem = { kind:Exclude<SearchKind,"all">; resource_id:string; model_id:string; title:string };
export type NotificationItem = { event_id:string; created_at:string; read_at:string|null; crm_follow_up_events:{crm_id:string;opportunity_id:string;kind:string} };

export const defaultPreferences: WorkspacePreferences = {favorites:[],recent:[],hidden:[],collapsed:false,muteCommercial:false,searchKind:"all"};

export const commands = [
  ...commandModules.map(module => ({id:module,description:moduleTitle(module),category:"Navegação",href:moduleUrl(module),permission:"read"} as const)),
  {id:"create-budget", description:"Criar orçamento", category:"Criação", href:"/app?novo=1", permission:"write"},
] as const;

export function opportunityUrl(org:string, model:string, opportunity?:string, offer=false) {
  const params = new URLSearchParams({organization:org});
  if (opportunity) params.set("opportunity",opportunity);
  return `/app/crm/${model}?${params}${opportunity ? `#${offer ? "oferta" : "oportunidade"}-${opportunity}` : ""}`;
}

export function workspacePath(href:string, org:string | undefined) {
  if (!org) return href;
  const [destination,fragment] = href.split("#");
  const [path,query] = destination.split("?");
  const params = new URLSearchParams(query);
  params.set("organization",org);
  return `${path}?${params}${fragment?`#${fragment}`:""}`;
}
