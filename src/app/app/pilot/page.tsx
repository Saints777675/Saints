import { forbidden } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ApiError } from "@/server/core/api";
import { pilotColumns,pilotMetrics,savePilotBaseline } from "@/server/modules/operations/pilot-metrics";

async function updateBaseline(form:FormData) {
  "use server";
  await savePilotBaseline(form);
  revalidatePath("/app/pilot");
}

export default async function PilotPage({searchParams}:{searchParams:Promise<{days?:string;org?:string}>}) {
  const {days,org}=await searchParams;
  const period=days==="30"?30:7;
  const studios=await pilotMetrics(period).catch(error=>{
    if(error instanceof ApiError && ["forbidden","unauthenticated"].includes(error.code)) forbidden();
    return null;
  });
  if(!studios) return <><h1>Dados do piloto</h1><p role="alert">Os dados do piloto estão indisponíveis.</p></>;
  const rows=studios.filter(studio=>!org||studio.id===org);
  const query=new URLSearchParams({days:String(period)});
  if(org) query.set("org",org);
  const numbers=new Intl.NumberFormat("pt-BR",{maximumFractionDigits:2});
  return <section aria-labelledby="pilot-heading">
    <h1 id="pilot-heading">Dados do piloto</h1>
    <form className="sa-form" action="/app/pilot">
      <label>Período<select name="days" defaultValue={period}><option value="7">7 dias</option><option value="30">30 dias</option></select></label>
      <label>Estúdio<select name="org" defaultValue={org??""}><option value="">Todos os estúdios</option>
        {studios.map(studio=><option key={studio.id} value={studio.id}>{studio.name}</option>)}</select></label>
      <div className="sa-actions"><button className="button primary">Filtrar</button>
        <a className="button secondary" href={`/api/v1/pilot-metrics?${query}`}>Exportar CSV</a></div>
    </form>
    <p>A taxa de faltas considera horários decorridos, excluindo cancelamentos e horários substituídos por reagendamento.</p>
    {rows.length===0&&<p>Nenhum estúdio encontrado.</p>}
    {rows.map(studio=><section key={studio.id} className="sa-card" aria-labelledby={studio.id}>
      <h2 id={studio.id}>{studio.name}</h2>
      <dl>{pilotColumns.map(([key,label])=><div key={key}><dt>{label}</dt>
        <dd>{studio[key]===null?"—":numbers.format(studio[key])}</dd></div>)}</dl>
      <details><summary>Rotina anterior ao piloto</summary>
        <form action={updateBaseline} className="sa-form">
          <input type="hidden" name="org" value={studio.id}/>
          <label>Rotina informada<textarea name="routine" maxLength={4000} defaultValue={studio.routine}/></label>
          <label>Números informados e período de referência<textarea name="figures" maxLength={2000} defaultValue={studio.figures}/></label>
          <button className="button secondary">Salvar rotina anterior</button>
        </form>
      </details>
    </section>)}
  </section>;
}
