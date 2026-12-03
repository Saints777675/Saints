import { z } from "../../lib/validation.mjs";
const field = z.string().trim().min(1).max(40);
const fields = z.array(field).min(1).max(8).refine(items=>new Set(items).size===items.length);
export const configuration = z.object({
 name:z.string().trim().min(2).max(80), segment:field, goal:z.string().trim().max(140),
 fields, stages:fields, entities:z.array(field).max(8), views:z.array(field).max(8), tasks:z.array(field).max(8), metrics:z.array(field).max(8),
});
export type Configuration=z.infer<typeof configuration>;
export const templates=[
 ["Comercial","Contato,Empresa,Valor",/comerc|vend|propost/],
 ["Agências","Cliente,Campanha,Responsável",/agencia|marketing/],
 ["Imobiliário","Cliente,Imóvel,Visita",/imov|imobil|visita/],
 ["Oficinas","Cliente,Veículo,Orçamento",/oficina|veiculo/],
 ["Assistência técnica","Cliente,Equipamento,Diagnóstico",/assistencia|equipamento/],
 ["Serviços","Cliente,Serviço,Prazo",/servic/],
 ["Atendimento","Contato,Canal,Prioridade",/atendimento|triagem/],
 ["Genérico","Contato,Próximo passo",undefined],
] as const;
export const initial:Configuration={
 name:"CRM comercial",segment:"Comercial",goal:"Acompanhar oportunidades",
 fields:["Contato","Empresa","Valor"],stages:["Novo","Em conversa","Proposta"],
 entities:["Leads","Contatos","Empresas","Oportunidades"],views:["Kanban","Lista de contatos"],
 tasks:["Agendar retorno","Revisar proposta"],metrics:["Oportunidades por etapa"],
};
export function suggestion(prompt:string){
 const text=prompt.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
 const [commercial,...segments] = templates;
 const specific = segments.find(([, , pattern]) => pattern?.test(text));
 const [segment,list] = specific ?? (commercial[2].test(text) ? commercial : templates[7]);
 return {...initial,name:"CRM "+segment.toLowerCase(),segment,fields:list.split(","),goal:prompt.trim().slice(0,140)};
}
