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
  ["Preciso de uma conta para explorar?", "A demonstração abre nesta página e usa exemplos fictícios. Você pode navegar livremente."],
  ["O que posso experimentar agora?", "Alterne entre a visão geral, o CRM, as automações e a prévia da Saints AI. As mudanças ficam apenas nesta página."],
  ["A Saints envia mensagens ou executa automações?", "Nesta demonstração, os fluxos são ilustrativos. Nenhuma mensagem é enviada e nenhum serviço externo é acionado."],
  ["Posso contratar um plano?", "Os cinco planos apresentam hipóteses de oferta. A contratação e a cobrança ainda estão em preparação."],
] as const;
