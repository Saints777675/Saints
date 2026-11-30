export const crmParts=[
  ["Contatos","contacts"],["Empresas","companies"],["Funil","pipeline"],["Tarefas","tasks"],["Configurar etapas","settings"],
] as const;
export type CrmPart=typeof crmParts[number][1];
