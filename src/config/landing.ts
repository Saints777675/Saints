export const navigation = [
  ["Plataforma", "/platform"], ["Soluções", "/solutions"], ["Como funciona", "/how-it-works"],
  ["Recursos", "/features"], ["Planos", "/pricing"],
] as const;

import { planCatalog } from "./plans";
export const plans=planCatalog.map(({name,price,description})=>[name,price,description] as const);

export const segments = [
  ["Prestadores de serviços", "Acompanhe o caminho de cada orçamento, da primeira conversa à aprovação."],
  ["Agências", "Reúna os pedidos dos clientes e veja quais campanhas aguardam retorno."],
  ["Imobiliárias", "Relacione cada contato aos imóveis visitados e ao próximo acompanhamento."],
  ["Oficinas", "Organize solicitações de revisão, orçamentos em aberto e retornos aos clientes."],
  ["Assistências técnicas", "Acompanhe o diagnóstico, a aprovação e a retirada de cada equipamento."],
  ["Pequenas empresas", "Distribua os atendimentos e mantenha as próximas tarefas à vista."],
] as const;

export const questions = [
  ["Preciso de uma conta para usar a Saints?", "Sim. Entre na sua conta para acessar seu workspace e os dados da sua organização."],
  ["Como começo a organizar meus orçamentos?", "Depois de entrar, crie um CRM e cadastre a primeira oportunidade com a data do próximo retorno."],
  ["A Saints envia mensagens ou executa automações?", "Os fluxos de automação do workspace são simulações. A Saints ainda não envia mensagens a clientes."],
  ["Posso contratar um plano?", "Os cinco planos apresentam hipóteses de oferta. A contratação e a cobrança ainda estão em preparação."],
] as const;
