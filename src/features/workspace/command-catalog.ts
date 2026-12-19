import { tools } from "./catalog";

export const commandModules = ["today", "crm", "assistant", "settings", "plans", "feedback", "help", "sales"] as const;
export type CommandModule = typeof commandModules[number];
export const moduleTitle = (module: CommandModule) => tools.find(([,section]) => section === (module === "today" ? "" : module))?.[0] ?? module;
export const moduleUrl = (module: CommandModule) => module === "today" ? "/app" : `/app/${module}`;
export const searchKinds = ["all", "budget", "contact", "model", "offer", "lead", "customer", "document"] as const;
export const searchLabels = {all:"Tudo",budget:"Orçamentos",contact:"Contatos dos pedidos",model:"Modelos de CRM",offer:"Propostas",lead:"Leads",customer:"Clientes e contatos",document:"Documentos"};
export type SearchKind = typeof searchKinds[number];
export type OrganizationPlan = "essential" | "pro";
export const organizationPlan = (value:unknown):OrganizationPlan => value === "pro" ? "pro" : "essential";
export type WorkspaceChoice = { id:string; name:string; role:"owner"|"admin"|"member"|"viewer"; plan?:OrganizationPlan; segment?:WorkspaceSegment };
export type WorkspaceSegment = "estetica_automotiva";

export const segmentNavigation = {
  estetica_automotiva: [
    ["Hoje", "/app"],
    ["Agenda", "/app/agenda"],
    ["Orçamentos", "/app/sales/proposals?mode=quotes"],
    ["Clientes e veículos", "/app/sales/contacts"],
    ["Configurações", "/app/settings/workspace"],
  ],
} as const satisfies Record<WorkspaceSegment, readonly (readonly [string, string])[]>;

export function canOpenWorkspaceSettings(workspace?: Pick<WorkspaceChoice, "segment" | "role">) {
  return !workspace?.segment || workspace.role === "owner";
}

export const essentialNavigation = [
  ["Hoje","/app"],
  ["Funil","/app/sales/opportunities"],
  ["Propostas","/app/sales/proposals"],
  ["Saints IA","/app/assistant"],
  ["Minha Empresa","/app/settings/workspace"],
] as const;
export type WorkspacePreferences = { favorites:CommandModule[]; recent:CommandModule[]; hidden:CommandModule[]; collapsed:boolean; muteCommercial:boolean; searchKind:SearchKind };
export type PreferenceRecord = { revision:number; preferences:WorkspacePreferences };
export type SearchItem = { kind:Exclude<SearchKind,"all">; resource_id:string; model_id:string|null; title:string };
export type NotificationItem = { event_id:string; created_at:string; read_at:string|null; crm_follow_up_events:{crm_id:string;opportunity_id:string;kind:string} };

export const defaultPreferences: WorkspacePreferences = {favorites:[],recent:[],hidden:[],collapsed:false,muteCommercial:false,searchKind:"all"};

export const commands = [
  ...commandModules.map(module => ({id:module,description:moduleTitle(module),category:"Navegação",href:moduleUrl(module),permission:"read"} as const)),
  {id:"create-budget", description:"Criar orçamento", category:"Criação", href:"/app?novo=1", permission:"write"},
  {id:"create-lead", description:"Criar lead", category:"Criação", href:"/app/sales/leads?novo=1", permission:"write"},
] as const;

export function opportunityUrl(org:string, model:string, opportunity?:string, offer=false) {
  const params = new URLSearchParams({organization:org});
  if (opportunity) params.set("opportunity",opportunity);
  return `/app/crm/${model}?${params}${opportunity ? `#${offer ? "oferta" : "oportunidade"}-${opportunity}` : ""}`;
}

export function searchRecordUrl(org:string,item:SearchItem) {
  const view=item.kind==="lead"?"sales/leads":item.kind==="customer"?"sales/contacts":item.kind==="document"?"administration/documents":null;
  if(view)return `/app/${view}?${new URLSearchParams({organization:org,id:item.resource_id})}`;
  return item.model_id?opportunityUrl(org,item.model_id,item.kind==="model"?undefined:item.resource_id,item.kind==="offer"):workspacePath("/app/crm",org);
}

export function workspacePath(href:string, org:string | undefined) {
  if (!org) return href;
  const [destination,fragment] = href.split("#");
  const [path,query] = destination.split("?");
  const params = new URLSearchParams(query);
  params.set("organization",org);
  return `${path}?${params}${fragment?`#${fragment}`:""}`;
}
