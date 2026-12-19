export const automotiveSegment = {
  name: "Estética Automotiva",
  href: "/estetica-automotiva",
} as const;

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
