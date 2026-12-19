import {Overview} from "@/features/workspace/Overview";
import {loadWorkspace} from "@/lib/auth";
import {listFollowUps} from "@/server/modules/crm/opportunities";
import {FollowUps} from "@/features/workspace/FollowUps";
import {BudgetStart} from "@/features/crm/BudgetStart";
import { notFound } from "next/navigation";
import { currentWorkspace } from "@/server/modules/organizations/experience";
import { essentialToday } from "@/features/workspace/essential-today";
import { opportunityUrl,workspacePath } from "@/features/workspace/command-catalog";
import { supportAlertCount } from "@/server/modules/support/service";
import { FirstSteps } from "@/features/workspace/FirstSteps";
import { readActiveCatalog } from "@/server/modules/organizations/catalog";
import { workspaceResourceLabels } from "@/config/segments";
import Link from "next/link";
import { studioQuoteUrl } from "@/features/commercial/studio-quote-contract";
export default async function Page({searchParams}:{searchParams:Promise<{organization?:string}>}){
  const {workspace}=await loadWorkspace();
  const {organization}=await searchParams;
  const active=await currentWorkspace(organization).catch(()=>undefined);
  if (organization && !active) notFound();
  if (!active) return <Overview base="/app" displayName={workspace?.display_name}/>;
  const essential=active.plan!=="pro";
  const writable=active.role!=="viewer";
  const budgets=workspacePath("/app/sales/opportunities?status=open",active.id);
  const [agenda,today,alerts,boxes]=await Promise.all([
    listFollowUps(active.id).catch(()=>null),
    essentialToday(active.id,active.timeZone).catch(()=>null),
    supportAlertCount(active.id).catch(()=>0),
    active.segment?readActiveCatalog(active.id,"boxes").catch(()=>null):undefined,
  ]);
  const resource = active.segment && workspaceResourceLabels[active.segment];
  const studioBoxes = resource ? <section className="sa-card" aria-labelledby="agenda-boxes">
    <h3 id="agenda-boxes">{resource.title}</h3>
    {boxes===null?<p role="status">O catálogo de {resource.plural} está indisponível.</p>
      : boxes?.length?<ul className="sa-list studio-box-list">{boxes.map(box=><li key={box.id}>
        <strong>{box.name}</strong>{box.description&&<p>{box.description}</p>}
      </li>)}</ul>:<p>Nenhum {resource.singular} ativo neste estúdio.</p>}
    <p>{resource.agendaNote}</p>
  </section>:null;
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
      {active.segment?<Link prefetch={false} className="button primary" href={studioQuoteUrl(active.id,{create:true})}>Novo orçamento</Link>:<BudgetStart organization={active.id}/>}
  </section>}>
    <FirstSteps organization={active.id} writable={writable} today={today}/>
    {agenda||today?.items ? <FollowUps items={[...items,...(today?.items??[])]} essential={essential}
      budgetsHref={workspacePath("/app/crm",active.id)} partialError={!agenda||!today?.items}>{studioBoxes}</FollowUps> : <section id="agenda" className="sa-card" tabIndex={-1}>
      <h2>Agenda de retornos</h2><p role="status">A agenda está indisponível. Atualize a página para tentar novamente.</p>
      {studioBoxes}
    </section>}
  </Overview>;
}
