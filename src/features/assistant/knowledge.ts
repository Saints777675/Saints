import { questions,plans } from "@/config/landing";
export type AssistantStep="budget"|"agenda"|"proposal";
type Answer = readonly [string,string,string,AssistantStep?];

export const knowledge:readonly Answer[]=[
 ["Tenho um cliente aguardando um orçamento. O que faço agora?","orcamento orcamentos pedido aguardando esperando cliente","Abra Orçamentos e procure o pedido do cliente. Se ele ainda não estiver registrado, cadastre o serviço, o contato e a data de retorno. Dentro do pedido, escolha Preparar proposta com IA.","budget"],
 ["O que falta para minha proposta ficar pronta?","proposta oferta rascunho preco validade condicoes","Abra o orçamento e selecione Preparar proposta com IA. Confira o serviço incluído e preencha os itens, o preço, a validade e as condições antes de salvar.","proposal"],
 ["Quem precisa de retorno hoje?","retorno retornos reagendar atrasado agenda hoje","Abra a agenda e confira os atrasados e os retornos de hoje. Se o cliente pediu outra data, abra o orçamento e escolha Reagendar.","agenda"],
 ["O que é a Saints?","saints plataforma negocio","A Saints organiza pedidos de orçamento, clientes e retornos. A partir de um pedido salvo, você pode preparar uma proposta para revisar.","budget"],
 ["Como criar um CRM?","crm cadastro funil","Na área Orçamentos, escolha um template se quiser personalizar o CRM. Para começar com o modelo inicial, use Cadastrar orçamento.","budget"],
 ["Como funcionam as automações?","automacao automacoes gatilho fluxo","Escolha um gatilho e uma ação em Automações. Execute a simulação para ver o resultado no histórico local."],
 ["Como melhorar meu atendimento?","atendimento conversa suporte","Em Atendimento, selecione uma conversa, priorize a solicitação e revise a sugestão de resposta."],
 ["Quais planos estão disponíveis?","planos plano preco assinatura","A prévia apresenta "+plans.map(([name,price])=>name+" ("+price+")").join(", ")+". Os valores são ilustrativos."],
 ["Como utilizar o dashboard?","dashboard painel indicadores","Na tela Hoje, consulte os retornos e abra o pedido que precisa de ação.","agenda"],
 ["Quais recursos estão em demonstração?","demo demonstracao recursos","Automações, atendimento, vendas e administração exibem simulações ou exemplos. Os pedidos e as propostas salvos na área Orçamentos ficam no seu espaço."],
 ["Como organizar minhas vendas?","venda vendas proposta comercial","Abra Vendas para acompanhar o funil, as propostas e as tarefas de retorno de exemplo."],
 ["Como acompanhar tarefas administrativas?","administracao tarefas documentos checklist","Em Administração, marque etapas do checklist e experimente a classificação de documentos usando apenas um título fictício."],
 ...questions.map(([question,answer]):Answer=>[question,"",answer]),
];

const normalize=(value:string)=>value.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu,"");
export function localReply(question:string):{answer:string;next?:AssistantStep}{
  const text=normalize(question);
  const tokens=new Set(text.match(/[a-z]{3,}/g));
  let best=0;
  let reply:{answer:string;next?:AssistantStep}={answer:"Ainda não encontrei essa resposta na base da Saints. Tente perguntar como cadastrar um orçamento, acompanhar um retorno ou preparar uma proposta."};
  for(const [title,terms,answer,next] of knowledge){
   const score=text===normalize(title)?100:normalize(terms).split(" ").filter(term=>tokens.has(term)).length;
   if(score>best){best=score;reply={answer,next};}
  }
  return reply;
}
