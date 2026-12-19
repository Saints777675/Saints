import { pilotColumns,pilotMetrics } from "@/server/modules/operations/pilot-metrics";
import { respond } from "@/server/core/api";

function cell(value:string|number|null) {
  const text=String(value??"");
  const safe=/^[\s]*[=+@-]|^[\r\n\t]/u.test(text)?"'"+text:text;
  return '"'+safe.replaceAll('"','""')+'"';
}

export async function GET(request:Request) {
  const query=new URL(request.url).searchParams;
  const result=await respond(()=>pilotMetrics(query.get("days")==="30"?30:7,query.get("org")||undefined));
  if(!result.ok) return result;
  const {data}=await result.json() as {data:Awaited<ReturnType<typeof pilotMetrics>>};
  const rows=[["Estúdio",...pilotColumns.map(([,name])=>name)],
    ...data.map(studio=>[studio.name,...pilotColumns.map(([key])=>studio[key])])];
  return new Response("\uFEFF"+rows.map(row=>row.map(cell).join(",")).join("\r\n"),{
    headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":'attachment; filename="saints-piloto.csv"',
      "Cache-Control":"private, no-store"},
  });
}
