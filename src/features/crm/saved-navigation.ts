export const crmParts=[
  ["Contatos","contacts"],["Empresas","companies"],["Funil","pipeline"],["Tarefas","tasks"],["Configurações","settings"],
] as const;
export type CrmPart=typeof crmParts[number][1];
