export const essentialStages = ["Novo Contato","Em Orçamento","Fechado / Agendado","Retornar Depois"] as const;
export type EssentialStage = typeof essentialStages[number];

export function essentialStage(stage:string, outcome:"open"|"won"|"lost" = "open"):EssentialStage {
  if (outcome === "won") return "Fechado / Agendado";
  if (outcome === "lost") return "Retornar Depois";
  const label=stage.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
  if (/retorn|adiad|acompanham|paus|follow.?up|perdid/.test(label)) return "Retornar Depois";
  if (/fechad|agendad|conclu|ganh|aprov|contrat/.test(label)) return "Fechado / Agendado";
  if (/orcament|propost|negocia|analise|revis/.test(label)) return "Em Orçamento";
  return "Novo Contato";
}
