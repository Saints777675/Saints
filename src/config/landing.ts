export const navigation = [
  ["Plataforma", "/platform"], ["Soluções", "/solutions"], ["Como funciona", "/how-it-works"],
  ["Recursos", "/features"], ["Planos", "/pricing"],
] as const;

import { planCatalog } from "./plans";
export const plans=planCatalog.map(({name,price,description})=>[name,price,description] as const);

export const budgetPromise = "Organize seus pedidos de orçamento e saiba quem precisa de retorno hoje.";
export const budgetExample = [
  ["Pedido recebido", "Beatriz pediu a instalação de um ventilador."],
  ["Retorno marcado", "O profissional registrou o pedido e marcou um retorno para amanhã."],
  ["Proposta para revisar", "A Saints IA preparou um rascunho para o profissional revisar."],
] as const;
export const firstBudgetSteps = [
  ["Crie sua conta", "Entre na Saints. Se receber um e-mail de confirmação, abra o link para continuar.", "/register"],
  ["Dê um nome ao seu espaço", "É onde seus pedidos, clientes e propostas ficam guardados.", "/onboarding"],
  ["Cadastre um pedido de orçamento", "Informe o serviço, o contato e quando pretende voltar a falar com a pessoa.", "/app/crm"],
  ["Acompanhe o retorno", "Consulte a agenda para saber com quem falar e quando.", "/app"],
  ["Prepare uma proposta", "Abra o pedido e use a Saints IA para montar um rascunho e revisar os detalhes.", "/app/assistant"],
] as const;

export const segments = [
  ["Prestadores de serviços", "Acompanhe o caminho de cada orçamento, da primeira conversa à aprovação."],
  ["Agências", "Reúna os pedidos dos clientes e veja quais campanhas aguardam retorno."],
  ["Imobiliárias", "Relacione cada contato aos imóveis visitados e ao próximo acompanhamento."],
  ["Oficinas", "Organize solicitações de revisão, orçamentos em aberto e retornos aos clientes."],
  ["Assistências técnicas", "Acompanhe o diagnóstico, a aprovação e a retirada de cada equipamento."],
  ["Pequenas empresas", "Distribua os atendimentos e mantenha as próximas tarefas à vista."],
] as const;

export const questions = [
  ["Preciso de uma conta para usar a Saints?", "Sim. Entre na sua conta para acessar os pedidos e propostas guardados no seu espaço."],
  ["Como começo a organizar meus orçamentos?", "Depois de entrar, escolha Cadastrar primeiro orçamento. Informe o serviço, o contato e a data do próximo retorno."],
  ["O que é CRM?", "É a área de Orçamentos da Saints, onde você acompanha clientes, pedidos e retornos."],
  ["A Saints envia mensagens ou executa automações?", "Os fluxos de automação do workspace são simulações. A Saints ainda não envia mensagens a clientes."],
  ["Posso contratar um plano?", "Os cinco planos apresentam hipóteses de oferta. A contratação e a cobrança ainda estão em preparação."],
] as const;
