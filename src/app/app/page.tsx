import {Overview} from "@/features/workspace/Overview";
import {loadWorkspace} from "@/lib/auth";
import {listFollowUps} from "@/server/modules/crm/opportunities";
import {FollowUps} from "@/features/workspace/FollowUps";
import {BudgetStart} from "@/features/crm/BudgetStart";
import { notFound } from "next/navigation";
import { currentWorkspace } from "@/server/modules/organizations/experience";
import { essentialToday } from "@/features/workspace/essential-today";
<<<<<<< HEAD
import { opportunityUrl,workspacePath } from "@/features/workspace/command-catalog";
import { supportAlertCount } from "@/server/modules/support/service";
import { FirstSteps } from "@/features/workspace/FirstSteps";
=======
import { commercialUrl } from "@/features/commercial/contracts";
import { workspacePath } from "@/features/workspace/command-catalog";
>>>>>>> 71727aca6a0933c66e0afa33964c0a2e57b3e398
export default async function Page({searchParams}:{searchParams:Promise<{organization?:string}>}){
  const {workspace}=await loadWorkspace();
  const {organization}=await searchParams;
  const active=await currentWorkspace(organization).catch(()=>undefined);
  if (organization && !active) notFound();
<<<<<<< HEAD
  if (!active) return <Overview base="/app" displayName={workspace?.display_name}/>;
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
=======
  const essential=active?.plan!=="pro";
  const [agenda,today]=await Promise.all([
    active ? listFollowUps(active.id).catch(()=>null) : null,
    active&&essential ? essentialToday(active.id,active.timeZone).catch(()=>null) : null,
  ]);
  const items=agenda?.items.map(item=>({...item,controls:item.writable?{org:item.organization_id,model:item.crm_id,revision:item.revision,request:crypto.randomUUID()}:undefined,href:`/app/crm/${item.crm_id}?organization=${item.organization_id}&opportunity=${item.id}#oportunidade-${item.id}`}))??[];
  if (essential) return <Overview base="/app" displayName={workspace?.display_name} indicators={[
    {label:"Leads/Pedidos hoje",value:today?.leads??null,href:workspacePath("/app/sales/leads",active?.id)},
    {label:"Retornos pendentes",value:today?.returns??null,href:"#agenda"},
    {label:"Propostas na semana",value:today?.proposals??null,href:workspacePath("/app/sales/proposals",active?.id)},
  ]}>
    {active&&active.role!=="viewer"&&<section className="sa-card" id="primeiro-orcamento" aria-labelledby="start-budget">
      <h2 id="start-budget">Registrar um pedido</h2>
      <p>Adicione um contato ou registre um pedido que já precisa de orçamento.</p>
      <div className="sa-actions">
        <Link className="button" href={commercialUrl(active.id,"leads",{new:true})} prefetch={false}>Novo lead</Link>
        <BudgetStart organization={active.id}/>
      </div>
    </section>}
    {agenda||today?.items ? <FollowUps items={[...items,...(today?.items??[])]} essential partialError={!agenda||!today?.items}/> : <section id="agenda" className="sa-card"><h2>Agenda de retornos</h2><p role="status">A agenda está indisponível. Atualize a página para tentar novamente.</p></section>}
  </Overview>;
  return <Overview base="/app" displayName={workspace?.display_name}>
    {agenda ? <>
      {agenda.canCreate&&!agenda.hasBudgets&&<section className="sa-card" id="primeiro-orcamento" tabIndex={-1} aria-labelledby="start-budget">
        <h2 id="start-budget">Seu primeiro orçamento</h2>
        <p>Registre o serviço, o cliente e quando pretende voltar a falar com ele.</p>
        <BudgetStart organization={active?.id}/>
      </section>}
      {agenda.canCreate&&agenda.hasBudgets&&<BudgetStart organization={active?.id}/>}
      <FollowUps items={items}/>
    </>:<div><p role="status">A agenda está indisponível. Atualize a página para tentar novamente.</p><Link href="/app/crm" prefetch={false}>Ver orçamentos</Link></div>}
>>>>>>> 71727aca6a0933c66e0afa33964c0a2e57b3e398
  </Overview>;
}
