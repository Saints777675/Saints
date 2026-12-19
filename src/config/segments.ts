export type SegmentStatus = "lançado" | "em breve";

type Segment = {
  name: string;
  href: `/${string}`;
  status: SegmentStatus;
  badge: string;
  summary: string;
};

export const automotiveSegment = {
  name: "Estética Automotiva",
  href: "/estetica-automotiva",
  status: "lançado",
  badge: "Versão disponível",
  summary:
    "A versão da Saints para Estética Automotiva já está no ar. Envie orçamentos pelo WhatsApp, receba a aprovação pelo celular sem criar conta, organize a agenda por box e acompanhe cada veículo da chegada ao retorno de manutenção.",
} as const satisfies Segment;

export const segments: readonly Segment[] = [automotiveSegment];
export const availableSegments = segments.filter(segment => segment.status !== "em breve");

export type WorkspaceResourceLabels = {
  singular: string;
  plural: string;
  title: string;
  description: string;
  agendaNote: string;
};

export const workspaceResourceLabels = {
  estetica_automotiva: {
    singular: "box",
    plural: "boxes",
    title: "Boxes disponíveis",
    description: "Organize as áreas de trabalho e a ordem em que aparecem na agenda.",
    agendaNote: "Acompanhe reservas por box, bloqueios e confirmações diretamente na agenda do estúdio.",
  },
} as const satisfies Record<string, WorkspaceResourceLabels>;
