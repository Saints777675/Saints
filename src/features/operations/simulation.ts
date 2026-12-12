import { z } from "../../lib/validation.mjs";

export const automationTemplates=[
 ["Novo lead","Criar registro no CRM"],["Novo atendimento","Criar tarefa"],["Nova oportunidade","Criar lembrete"],
 ["Cliente interessado","Simular acompanhamento"],["Solicitação recebida","Classificar atendimento"],
 ["Agendamento solicitado","Criar evento demonstrativo"],["Documento recebido","Simular classificação"],
 ["Tarefa concluída","Atualizar status"],["Proposta criada","Acompanhar proposta"],["Solicitação administrativa","Criar tarefa interna"],
] as const;
const triggers=automationTemplates.map(([trigger])=>trigger);
const actions=automationTemplates.map(([,action])=>action);
export const simulation=z.strictObject({
  trigger:z.enum(triggers),action:z.enum(actions),field:z.string().trim().max(80),
  condition:z.enum(["always","field_present"]),
});
export type Simulation=z.infer<typeof simulation>;
export function simulateLocally(input:unknown){
  const {trigger,action,field,condition}=simulation.parse(input);
  const applied=condition==="always"||Boolean(field);
  if(!applied)return {applied,summary:"Condição não atendida. Nenhuma ação foi simulada."};
  return {applied,summary:`${trigger} → ${action}${field?" · "+field:""}. Resultado local.`};
}

export function classifyDocument(input:string){
  const title=z.string().trim().min(1).max(120).parse(input);
  if(/proposta|orçamento/i.test(title))return "Comercial";
  if(/prazo|agenda/i.test(title))return "Prazos";
  return "Solicitações internas";
}
