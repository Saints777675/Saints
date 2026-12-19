import { Overview } from "@/features/workspace/Overview";
import { loadWorkspace } from "@/lib/auth";
import { listFollowUps } from "@/server/modules/crm/opportunities";
import { FollowUps } from "@/features/workspace/FollowUps";
import { BudgetStart } from "@/features/crm/BudgetStart";
import { notFound } from "next/navigation";
import { currentWorkspace } from "@/server/modules/organizations/experience";
import { essentialToday } from "@/features/workspace/essential-today";
import { opportunityUrl, workspacePath } from "@/features/workspace/command-catalog";
import { supportAlertCount } from "@/server/modules/support/service";
import { FirstSteps } from "@/features/workspace/FirstSteps";
import { z } from "@/lib/validation.mjs";
import { readStudioTodayBoard } from "@/server/modules/operations/studio-today";
import { StudioTodayWorkspace } from "@/features/operations/StudioTodayWorkspace";
export default async function Page({searchParams}:{searchParams:Promise<{organization?:string;date?:string}>}){
  const {workspace}=await loadWorkspace();
  const {organization,date}=await searchParams;
  const active=await currentWorkspace(organization).catch(()=>undefined);
  if (organization && !active) notFound();
  if (!active) return <Overview base="/app" displayName={workspace?.display_name}/>;
  if (active.segment==="estetica_automotiva") {
    const parsedDate=z.iso.date().safeParse(date).data;
    const board=await readStudioTodayBoard(active.id,parsedDate?{date:parsedDate}:{}).catch(()=>null);
    if (!board) {
      return <section className="sa-card">
        <h1>Hoje</h1>
        <p role="alert">A operação do dia está indisponível neste ambiente. Atualize a página para tentar novamente.</p>
      </section>;
    }
    return <StudioTodayWorkspace key={`${board.organizationId}:${board.date}`} initialSnapshot={board}/>;
  }
  const essential=active.plan!=="pro";
  const writable=active.role!=="viewer";
  const budgets=workspacePath("/app/sales/opportunities?status=open",active.id);
  const [agenda,today,alerts]=await Promise.all([
    listFollowUps(active.id).catch(()=>null),
    essentialToday(active.id,active.timeZone).catch(()=>null),
    supportAlertCount(active.id).catch(()=>0),
  ]);
  const support={href:workspacePath("/app/support",active.id),alerts};
  const items=agenda?.items.map(item=>({...item,
    controls:item.writable?{org:item.organization_id,model:item.crm_id,revision:item.revision,request:crypto.randomUUID()}:undefined,
    href:opportunityUrl(active.id,item.crm_id,item.id),
  }))??[];
  return <Overview base="/app" displayName={workspace?.display_name} support={support} indicators={[
    {label:"Retornos de hoje e atrasados",value:today?.returns??null,href:workspacePath("/app#agenda",active.id)},
    {label:"Orçamentos em aberto",value:today?.openBudgets??null,href:budgets},
  ]} primaryAction={writable&&<section className="sa-card workspace-budget-start" id="primeiro-orcamento" tabIndex={-1} aria-labelledby="start-budget">
    <h2 id="start-budget">{!today?.firstBudget&&!agenda?.hasBudgets?"Seu primeiro orçamento":"Registrar orçamento"}</h2>
      <BudgetStart organization={active.id}/>
  </section>}>
    <FirstSteps organization={active.id} writable={writable} today={today}/>
    {agenda||today?.items ? <FollowUps items={[...items,...(today?.items??[])]} essential={essential}
      budgetsHref={workspacePath("/app/crm",active.id)} partialError={!agenda||!today?.items}/> : <section id="agenda" className="sa-card" tabIndex={-1}>
      <h2>Agenda de retornos</h2><p role="status">A agenda está indisponível. Atualize a página para tentar novamente.</p>
    </section>}
  </Overview>;
}
