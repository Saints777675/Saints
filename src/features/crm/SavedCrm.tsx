import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { crmPage,getCrm,listCrm } from "@/server/modules/crm/service";
import { listOrganizations } from "@/server/modules/organizations/access";
import { currentWorkspace, workspaceExperience } from "@/server/modules/organizations/experience";
import { workspacePath } from "@/features/workspace/command-catalog";
import { ApiError } from "@/server/core/api";
import { SavedModel } from "./SavedModel";
import type { CrmPart } from "./saved-navigation";
import { listOpportunities } from "@/server/modules/crm/opportunities";
import { OpportunityBoard } from "./OpportunityBoard";
import { modelWorkflow,openOffer } from "@/server/modules/crm/workflow";
import { BudgetStart } from "./BudgetStart";
import { internalDemoEnabled } from "@/config/environment";
import { displayDate } from "./follow-ups";
import { readActiveCatalog } from "@/server/modules/organizations/catalog";

const unavailable = <p className="sa-card" role="status">O catálogo está temporariamente indisponível. Atualize a página em instantes.</p>;

export async function SavedCrm({organization,record,part,page,opportunity,start,catalog=false}:{organization?:string;record?:string;part?:CrmPart;page?:string;opportunity?:string;start?:boolean;catalog?:boolean}){
  if(record && !z.uuid().safeParse(record).success) notFound();
  let organizations:Awaited<ReturnType<typeof listOrganizations>>;
  try {organizations=await listOrganizations();}
  catch {return unavailable;}
  const context=await currentWorkspace(organization,organizations).catch(()=>undefined);
  if(!context) notFound();

  if(record){
    const model=await getCrm(context.id,record).catch(error=>{
      if(error instanceof ApiError && error.code==="not_found") return null;
      return undefined;
    });
    if(model===undefined) return unavailable;
    if(!model) notFound();
    const selected=z.uuid().safeParse(opportunity).data;
    const board=!part || part==="pipeline";
    const [opportunities,history,saved,creationRequest,services]=await Promise.all([
      board||part==="contacts"?listOpportunities(context.id,record,selected).catch(()=>null):undefined,
      board?modelWorkflow(context.id,record,selected).catch(()=>null):undefined,
      board&&selected?openOffer({org:context.id,model:record,opportunity:selected}).catch(()=>undefined):undefined,
      board&&context.role!=="viewer"?workspaceExperience(context.id,new URLSearchParams()).then(()=>crypto.randomUUID()).catch(()=>undefined):undefined,
      board&&context.segment&&context.role!=="viewer"?readActiveCatalog(context.id,"services").catch(()=>undefined):undefined,
    ]);
    const contacts=opportunities?.map(item=>item.contact);
    return <SavedModel organization={context} model={model} part={part} contacts={part==="contacts"?contacts:undefined}>
      {opportunities===null?unavailable:board&&opportunities&&<OpportunityBoard organization={context.id} crm={record} stages={model.configuration.stages} items={opportunities.map(item=>({...item,request:crypto.randomUUID()}))} selected={selected} writable={context.role!=="viewer"} history={history??null} savedOffer={saved?.offer} timeZone={context.timeZone} start={start} creationRequest={creationRequest} services={services}/>}
    </SavedModel>;
  }
  const current=crmPage.safeParse(page);
  if(!current.success) notFound();
  const [result,recent]=await Promise.all([
    listCrm(context.id,current.data).catch(()=>undefined),
    catalog?listOpportunities(context.id).catch(()=>null):undefined,
  ]);
  if(!result) return unavailable;
  const {models,hasMore}=result;
  const pageUrl=(number:number)=>`/app/crm${catalog?"":"/saved"}?organization=${context.id}&page=${number}`;
  const modelsSection=<>
    {models.length===0?<p>Este espaço ainda não tem modelos salvos.</p>:<ul className="sa-list">
      {models.map(model=><li key={model.id}><Link prefetch={false} href={`/app/crm/${model.id}?organization=${context.id}`}>{model.name}</Link><p>{model.configuration.segment} · Revisão {model.revision}</p></li>)}</ul>}
    {(hasMore||current.data>1)&&<nav className="sa-links" aria-label="Páginas dos modelos">
      {current.data>1&&<Link prefetch={false} href={pageUrl(current.data-1)}>Página anterior</Link>}
      {hasMore&&<Link prefetch={false} href={pageUrl(current.data+1)}>Próxima página</Link>}
    </nav>}
    {context.role!=="viewer"&&<div className="sa-links"><Link prefetch={false} href={workspacePath("/app/crm/new",context.id)}>Criar modelo personalizado</Link></div>}
  </>;
  const outcomes={open:"Aberto",won:"Ganho",lost:"Perdido"};
  return <><h1>{catalog?"Orçamentos":"Modelos salvos"}</h1><p>{catalog?"Acompanhe seus pedidos, clientes e retornos.":"Cada modelo organiza os pedidos e as etapas de um espaço."}</p>
    {context.role!=="viewer"&&<div className="sa-card"><BudgetStart organization={context.id}/></div>}
    {catalog&&<section className="sa-card" aria-labelledby="recent-budgets">
      <h2 id="recent-budgets">Pedidos recentes</h2>
      {recent===null?<p role="status">A lista de pedidos ficou indisponível. Atualize a página para tentar novamente.</p>:
        recent?.length?<ul className="sa-list">{recent.map(item=><li key={item.id}>
          <Link prefetch={false} href={`/app/crm/${item.crm_id}?organization=${context.id}&opportunity=${item.id}#oportunidade-${item.id}`}>{item.title}</Link>
          <p>{item.contact} · {item.stage} · {outcomes[item.outcome]} · {displayDate(item.next_contact)}</p>
        </li>)}</ul>:<p>Os pedidos cadastrados neste espaço aparecem aqui.</p>}
    </section>}
    {catalog?<details className="sa-card" open={current.data>1||undefined}><summary>Modelos e etapas</summary>{modelsSection}</details>:<div className="sa-card">{modelsSection}</div>}
    <div className="sa-links">
      {!catalog&&<Link prefetch={false} href={workspacePath("/app/crm",context.id)}>Voltar a Orçamentos</Link>}
      {internalDemoEnabled()&&<Link prefetch={false} href="/demo/crm">Explorar com dados fictícios</Link>}</div>
  </>;
}
