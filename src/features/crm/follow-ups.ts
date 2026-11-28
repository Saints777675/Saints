export const workspaceTimeZone = "America/Sao_Paulo";

export function workspaceDate(timeZone = workspaceTimeZone, now = new Date()) {
  const parts = new Intl.DateTimeFormat("en", { timeZone, year:"numeric", month:"2-digit", day:"2-digit" }).formatToParts(now);
  return ["year","month","day"].map(key => parts.find(part => part.type === key)?.value).join("-");
}

export const followUpGroups = [
  {key:"today",title:"Retornos de hoje",empty:"Nenhum retorno agendado para hoje."},
  {key:"late",title:"Retornos atrasados",empty:"Nenhum retorno atrasado."},
  {key:"missing",title:"Sem próximo passo",empty:"Todas as oportunidades registradas têm retorno marcado."},
] as const;

export function followUpGroup(date: string | null, today: string) {
  if (!date) return "missing";
  if (date === today) return "today";
  return date < today ? "late" : null;
}

export function displayDate(date: string | null) {
  return date ? date.split("-").reverse().join("/") : "Sem data de retorno";
}
