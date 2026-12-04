import {Overview} from "@/features/workspace/Overview";
import {loadWorkspace} from "@/lib/auth";
import {listFollowUps} from "@/server/modules/crm/opportunities";
import {FollowUps} from "@/features/workspace/FollowUps";
import {BudgetStart} from "@/features/crm/BudgetStart";
import Link from "next/link";
import { notFound } from "next/navigation";
import { currentWorkspace } from "@/server/modules/organizations/experience";
export default async function Page({searchParams}:{searchParams:Promise<{organization?:string}>}){
  const {workspace}=await loadWorkspace();
  const {organization}=await searchParams;
  const active=await currentWorkspace(organization).catch(()=>undefined);
  if (organization && !active) notFound();
  const agenda=active ? await listFollowUps(active.id).catch(()=>null) : null;
  return <Overview base="/app" displayName={workspace?.display_name}>
    {agenda ? <>
      {agenda.canCreate&&!agenda.hasBudgets&&<section className="sa-card" id="primeiro-orcamento" tabIndex={-1} aria-labelledby="start-budget">
        <h2 id="start-budget">Seu primeiro orçamento</h2>
        <p>Registre o serviço, o cliente e quando pretende voltar a falar com ele.</p>
        <BudgetStart organization={active?.id}/>
      </section>}
      {agenda.canCreate&&agenda.hasBudgets&&<BudgetStart organization={active?.id}/>}
      <FollowUps items={agenda.items.map(item=>({...item,controls:item.writable?{org:item.organization_id,model:item.crm_id,revision:item.revision,request:crypto.randomUUID()}:undefined,href:`/app/crm/${item.crm_id}?organization=${item.organization_id}&opportunity=${item.id}#oportunidade-${item.id}`}))}/>
    </>:<div><p role="status">A agenda está indisponível. Atualize a página para tentar novamente.</p><Link href="/app/crm" prefetch={false}>Ver orçamentos</Link></div>}
  </Overview>;
}
