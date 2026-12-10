export const tools = [
  ["Hoje",""],["Saints IA","assistant"],["Orçamentos","crm"],["Automações","automations"],
  ["Atendimento","support"],["Vendas","sales"],["Administração","administration"],
  ["Planos","plans"],["Configurações","settings"],["Feedback","feedback"],["Ajuda","help"],
] as const;
export type Section = typeof tools[number][1];

export const upcomingDescriptions = {
  automations: "Você poderá configurar lembretes e acompanhamentos para seus pedidos.",
  support: "Você poderá reunir as conversas com clientes e acompanhar quem aguarda retorno.",
};

export const childrenBySection={
  crm:[["Criar modelo","new"],["Templates","templates"],["Modelos salvos","saved"]],
  automations:[["Nova automação","new"],["Templates","templates"],["Histórico","history"]],
  support:[["Caixa de entrada","inbox"],["Conversas","conversations"],["Indicadores","analytics"]],
  sales:[["Leads","leads"],["Negociações","opportunities"],["Propostas","proposals"],["Clientes e contatos","contacts"],["Retornos comerciais","follow-ups"],["Atividades","activities"]],
  administration:[["Tarefas","tasks"],["Documentos","documents"],["Solicitações","requests"],["Processos","processes"]],
  plans:[["Comparar planos","compare"]],
  settings:[["Perfil","profile"],["Seu espaço","workspace"],["Segurança","security"],["Privacidade","privacy"],["Aparência","appearance"]],
} as const;

export function allowedSubview(section:string,view:string){
  const options=childrenBySection[section as keyof typeof childrenBySection];
  return options?.some(([,route])=>route===view)??false;
}

export const feedbackCategories = [
  "Sugerir funcionalidade", "Reportar problema", "Solicitar integração",
  "Avaliar experiência", "Deixar comentário",
] as const;
