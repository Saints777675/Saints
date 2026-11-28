import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { crmPage,getCrm,listCrm } from "@/server/modules/crm/service";
import { listOrganizations } from "@/server/modules/organizations/access";
import { ApiError } from "@/server/core/api";
import { SavedModel } from "./SavedModel";
import type { CrmPart } from "./saved-navigation";

const unavailable = <p className="sa-card" role="status">O catálogo está temporariamente indisponível. Atualize a página em instantes.</p>;

export async function SavedCrm({organization,record,part,page}:{organization?:string;record?:string;part?:CrmPart;page?:string}){
  if(record && !z.uuid().safeParse(record).success) notFound();
  let organizations:Awaited<ReturnType<typeof listOrganizations>>;
  try {organizations=await listOrganizations();}
  catch {return unavailable;}
  const context=organization?organizations.find(item=>item.id===organization):organizations[0];
  if(!context) notFound();

  if(record){
    const model=await getCrm(context.id,record).catch(error=>{
      if(error instanceof ApiError && error.code==="not_found") return null;
      return undefined;
    });
    if(model===undefined) return unavailable;
    if(!model) notFound();
    return <SavedModel organization={context} model={model} part={part}/>;
  }
  const current=crmPage.safeParse(page);
  if(!current.success) notFound();
  const result=await listCrm(context.id,current.data).catch(()=>undefined);
  if(!result) return unavailable;
  const {models,hasMore}=result;
  const pageUrl=(number:number)=>`/app/crm/saved?organization=${context.id}&page=${number}`;
  return <><h1>Modelos salvos</h1><p>Configurações demonstrativas guardadas no seu workspace.</p>
    <form method="get" className="sa-form"><label>Workspace<select name="organization" defaultValue={context.id}>
      {organizations.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <button type="submit" className="button secondary">Ver workspace</button>
    </form>
    {models.length===0?<p className="sa-card">Este workspace ainda não tem modelos salvos.</p>:<ul className="sa-card sa-list">
      {models.map(model=><li key={model.id}><Link prefetch={false} href={`/app/crm/${model.id}?organization=${context.id}`}>{model.name}</Link><p>{model.configuration.segment} · Revisão {model.revision}</p></li>)}</ul>}
    {(hasMore||current.data>1)&&<nav className="sa-links" aria-label="Páginas dos modelos">
      {current.data>1&&<Link prefetch={false} href={pageUrl(current.data-1)}>Página anterior</Link>}
      {hasMore&&<Link prefetch={false} href={pageUrl(current.data+1)}>Próxima página</Link>}
    </nav>}
    <div className="sa-links"><Link prefetch={false} href="/app/crm/new">Criar modelo</Link><Link prefetch={false} href="/app/crm">Voltar ao CRM</Link></div>
  </>;
}
