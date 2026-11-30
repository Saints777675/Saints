export const workspaceTimeZone = "America/Sao_Paulo";

export function workspaceDate(timeZone = workspaceTimeZone, now = new Date()) {
  const parts = new Intl.DateTimeFormat("en", { timeZone, year:"numeric", month:"2-digit", day:"2-digit" }).formatToParts(now);
  return ["year","month","day"].map(key => parts.find(part => part.type === key)?.value).join("-");
}

export const followUpGroups = [
  {key:"late",title:"Atrasados",empty:"Nenhum retorno atrasado."},
  {key:"today",title:"Hoje",empty:"Nenhum retorno hoje. Consulte os próximos 7 dias."},
  {key:"upcoming",title:"Próximos 7 dias",empty:"Nenhum retorno marcado para os próximos 7 dias."},
  {key:"missing",title:"Sem data",empty:"Nenhum pedido aberto sem data de retorno."},
] as const;

export function addCalendarDays(date: string, days: number) {
  const day = new Date(date + "T00:00:00Z");
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

export function followUpGroup(date: string | null, today: string) {
  if (!date) return "missing";
  if (date < today) return "late";
  if (date === today) return "today";
  return date <= addCalendarDays(today, 7) ? "upcoming" : null;
}

export function displayDate(date: string | null) {
  return date ? date.split("-").reverse().join("/") : "Sem data de retorno";
}
