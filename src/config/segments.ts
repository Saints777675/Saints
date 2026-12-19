export type SegmentStatus = "piloto" | "lançado" | "em breve";

type Segment = {
  name: string;
  href: `/${string}`;
  status: SegmentStatus;
  summary: string;
};

export const automotiveSegment = {
  name: "Estética Automotiva",
  href: "/estetica-automotiva",
  status: "piloto",
  summary: "Envie orçamentos pelo WhatsApp, receba a decisão pelo celular sem conta, reserve horários por box e programe o retorno de manutenção.",
} as const satisfies Segment;

export const segments: readonly Segment[] = [automotiveSegment];
export const availableSegments = segments.filter(segment => segment.status !== "em breve");

export type WorkspaceResourceLabels = {
  singular:string;
  plural:string;
  title:string;
  description:string;
  agendaNote:string;
};

export const workspaceResourceLabels = {
  estetica_automotiva: {
    singular:"box",
    plural:"boxes",
    title:"Boxes disponíveis",
    description:"Organize as áreas de trabalho e a ordem em que aparecem na agenda.",
    agendaNote:"Acompanhe reservas por box, bloqueios e confirmações diretamente na agenda do estúdio.",
  },
} as const satisfies Record<string,WorkspaceResourceLabels>;

export const businessExamples = [
  ["Prestadores de serviços", "Acompanhe o caminho de cada orçamento, da primeira conversa à aprovação."],
  ["Agências", "Reúna os pedidos dos clientes e veja quais campanhas aguardam retorno."],
  ["Imobiliárias", "Relacione cada contato aos imóveis visitados e ao próximo acompanhamento."],
  ["Oficinas", "Organize solicitações de revisão, orçamentos em aberto e retornos aos clientes."],
  ["Assistências técnicas", "Acompanhe o diagnóstico, a aprovação e a retirada de cada equipamento."],
  ["Pequenas empresas", "Distribua os atendimentos e mantenha as próximas tarefas à vista."],
] as const;
