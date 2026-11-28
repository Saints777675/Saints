import { questions,plans } from "@/config/landing";
export const knowledge=[
 ["O que é a Saints?","saints plataforma negocio","A Saints reúne atendimento, CRM, vendas e automações em um espaço. Explore a demonstração para testar cada módulo."],
 ["Como criar um CRM?","crm cliente contato cadastro funil","Abra Meu CRM, escolha um template ou descreva seu objetivo. Revise os campos e as etapas antes de confirmar a prévia."],
 ["Como funcionam as automações?","automacao automacoes gatilho fluxo","Escolha um gatilho e uma ação em Automações. Execute a simulação para ver o resultado no histórico local."],
 ["Como melhorar meu atendimento?","atendimento conversa suporte","Em Atendimento, selecione uma conversa, priorize a solicitação e revise a sugestão de resposta."],
 ["Quais planos estão disponíveis?","planos plano preco assinatura","A prévia apresenta "+plans.map(([name,price])=>name+" ("+price+")").join(", ")+". Os valores são ilustrativos."],
 ["Como utilizar o dashboard?","dashboard painel indicadores","Use a Visão geral para acessar indicadores de exemplo, atividades recentes e os atalhos dos módulos."],
 ["Quais recursos estão em demonstração?","demo demonstracao recursos","Os módulos de CRM, Saints AI, automações, atendimento, vendas e administração usam dados fictícios e interações locais."],
 ["Como organizar minhas vendas?","venda vendas proposta comercial","Abra Vendas para acompanhar o funil, as propostas e as tarefas de retorno de exemplo."],
 ["Como acompanhar tarefas administrativas?","administracao tarefas documentos checklist","Em Administração, marque etapas do checklist e experimente a classificação de documentos usando apenas um título fictício."],
 ...questions.map(([question,answer])=>[question,question,answer]),
] as const;

export interface AssistantProvider { answer(question:string):Promise<string> }
const normalize=(value:string)=>value.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu,"");
export const localAssistant:AssistantProvider={
 async answer(question){
  const text=normalize(question);
  const tokens=new Set(text.match(/[a-z]{4,}/g));
  let best=0, answer="";
  for(const [title,terms,response] of knowledge){
   const score=text===normalize(title)?100:normalize(terms).split(" ").filter(term=>tokens.has(term)).length;
   if(score>best){best=score;answer=response;}
  }
  return answer||"Ainda não tenho uma resposta para isso na base local. Tente perguntar sobre CRM, automações, atendimento ou planos.";
 },
};
