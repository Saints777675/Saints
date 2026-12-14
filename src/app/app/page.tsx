import {Overview} from "@/features/workspace/Overview";
import {loadWorkspace} from "@/lib/auth";
import {listFollowUps} from "@/server/modules/crm/opportunities";
import {FollowUps} from "@/features/workspace/FollowUps";
import {BudgetStart} from "@/features/crm/BudgetStart";
import Link from "next/link";
import { notFound } from "next/navigation";
import { currentWorkspace } from "@/server/modules/organizations/experience";
import { essentialToday } from "@/features/workspace/essential-today";
import { commercialUrl } from "@/features/commercial/contracts";
import { workspacePath } from "@/features/workspace/command-catalog";
import { supportAlertCount } from "@/server/modules/support/service";
export default async function Page({searchParams}:{searchParams:Promise<{organization?:string}>}){
  const {workspace}=await loadWorkspace();
  const {organization}=await searchParams;
  const active=await currentWorkspace(organization).catch(()=>undefined);
  if (organization && !active) notFound();
  const essential=active?.plan!=="pro";
  const [agenda,today,alerts]=await Promise.all([
    active ? listFollowUps(active.id).catch(()=>null) : null,
    active&&essential ? essentialToday(active.id,active.timeZone).catch(()=>null) : null,
    active ? supportAlertCount(active.id).catch(()=>0) : 0,
  ]);
  const support=active ? {href:workspacePath("/app/support",active.id),alerts} : undefined;
  const items=agenda?.items.map(item=>({...item,controls:item.writable?{org:item.organization_id,model:item.crm_id,revision:item.revision,request:crypto.randomUUID()}:undefined,href:`/app/crm/${item.crm_id}?organization=${item.organization_id}&opportunity=${item.id}#oportunidade-${item.id}`}))??[];
  if (essential) return <Overview base="/app" displayName={workspace?.display_name} support={support} indicators={[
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
  return <Overview base="/app" displayName={workspace?.display_name} support={support}>
    {agenda ? <>
      {agenda.canCreate&&!agenda.hasBudgets&&<section className="sa-card" id="primeiro-orcamento" tabIndex={-1} aria-labelledby="start-budget">
        <h2 id="start-budget">Seu primeiro orçamento</h2>
        <p>Registre o serviço, o cliente e quando pretende voltar a falar com ele.</p>
        <BudgetStart organization={active?.id}/>
      </section>}
      {agenda.canCreate&&agenda.hasBudgets&&<BudgetStart organization={active?.id}/>}
      <FollowUps items={items}/>
    </>:<div><p role="status">A agenda está indisponível. Atualize a página para tentar novamente.</p><Link href="/app/crm" prefetch={false}>Ver orçamentos</Link></div>}
  </Overview>;
}
