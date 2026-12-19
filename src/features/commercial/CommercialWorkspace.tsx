"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/controls";
import { CommercialAssistantTools } from "@/features/assistant/CommercialAssistantTools";
import { displayDate } from "@/features/crm/follow-ups";
import type { Configuration } from "@/features/crm/templates";
import { commercialUrl, dealColumns, leadStates, type CommercialCommand, type CommercialView, type DealAmountTotals, type ScoreWeights, type ViewSettings } from "./contracts";
import { Contacts } from "./Contacts";
import { Deals } from "./Deals";
import { Leads } from "./Leads";
import { Documents } from "./Documents";
import type { VehicleAsset } from "./customer-assets";
import type { StudioService } from "@/features/workspace/catalog-contract";
import type { StudioReturnsSnapshot } from "@/features/operations/studio-today-contract";
import { StudioReturnsPanel } from "@/features/operations/StudioReturnsPanel";

type Item = {id:string;name:string};
type Negotiation = {id:string;title:string;crm_id:string;contact_id?:string|null;next_contact?:string|null;next_action?:string};
type Document = {id:string;title:string};
type Contact = Item & {company_id?:string|null;customer_at?:string|null};
type Activity = {id:string;kind:string;detail:string;created_at:string;actor_id:string|null;opportunity_id:string|null;lead_id:string|null;contact_id:string|null};
export type CommercialData = {
  rows:unknown[]; more:boolean; pipelines:(Item&{configuration:Configuration;revision:number})[];
  dealTotals?:DealAmountTotals|null;
  contacts:Contact[]; companies:(Item&{website:string})[]; members:{id:string;label:string}[]; templates:{id:string;name:string;kind:"proposal"|"quote"|"report"|"contract"|"document";scope:string;items:string;terms:string}[];
  views:(Item&{settings:ViewSettings})[]; weights:ScoreWeights; deals:Negotiation[]; entries:Activity[];
  relatedDeals:Negotiation[];relatedDocuments:Document[];relatedContacts:Contact[];offer?:Partial<import("./contracts").DocumentSnapshot>;today?:string;
  vehicles?:VehicleAsset[]; moreVehicles?:boolean;
  services?:StudioService[];
};
type Props = {organization:string; essential:boolean; role:"owner"|"admin"|"member"|"viewer"; view:CommercialView; record?:string; deal?:string; contact?:string; offer?:boolean;openOnly?:boolean;studioContacts?:boolean;initialReturns?:StudioReturnsSnapshot|null};
const activityLabels:Record<string,string>={lead_created:"Lead criado",lead_status:"Status alterado",lead_follow_up:"Retorno atualizado",deal_created:"Negociação criada",stage_changed:"Etapa alterada",deal_archived:"Negociação arquivada",deal_restored:"Negociação restaurada",customer_created:"Cliente cadastrado",contact_updated:"Contato atualizado",note:"Anotação",response:"Resposta registrada",proposal_approved:"Proposta aprovada",proposal_version:"Nova versão de documento",complete:"Retorno concluído",reschedule:"Retorno reagendado",won:"Negociação ganha",lost:"Negociação perdida",reopen:"Negociação reaberta"};
const initialSettings:ViewSettings = {layout:"board", group:"stage", columns:[...dealColumns],sort:"recent"};
const filterable = new Set<CommercialView>(["leads","opportunities","contacts","proposals","documents"]);

class CommercialRequestError extends Error {
  constructor(message:string,readonly status:number) {super(message);}
}

async function json<T>(url:string,options:RequestInit) {
  const response = await fetch(url,{...options,headers:{"Content-Type":"application/json"},cache:"no-store"});
  const payload = await response.json() as {data:T;error?:{code:string;message:string}};
  if (!response.ok) {
    const descriptions:Record<string,string>={invalid:"Confira os campos e as etapas em uso.",conflict:"O registro já existe ou foi alterado. Atualize a página antes de tentar novamente.",unavailable:"O módulo comercial está indisponível neste ambiente. Verifique se as migrations do workspace foram aplicadas."};
    throw new CommercialRequestError(descriptions[payload.error?.code??""]??payload.error?.message??"Não foi possível concluir a operação.",response.status);
  }
  return payload.data;
}

function History({organization,values,members}:{organization:string;values:Activity[];members:CommercialData["members"]}) {
  return <section className="sa-card" aria-label="Histórico comercial"><h2>Histórico comercial</h2>
    {values.length?<ul className="commercial-rows">{values.map(entry=>{
      const link=entry.opportunity_id?commercialUrl(organization,"opportunities",{id:entry.opportunity_id}):entry.lead_id?commercialUrl(organization,"leads",{id:entry.lead_id}):entry.contact_id?commercialUrl(organization,"contacts",{id:entry.contact_id}):null;
      return <li key={entry.id}><strong>{activityLabels[entry.kind]??entry.kind}</strong><span>{displayDate(entry.created_at.slice(0,10))} · {members.find(member=>member.id===entry.actor_id)?.label??"Workspace"}</span>{entry.detail&&<p>{entry.detail}</p>}{link&&<Link className="button secondary" href={link} prefetch={false}>Abrir registro</Link>}</li>;
    })}</ul>:<p>O histórico aparece aqui quando houver atividade.</p>}
  </section>;
}

function Related({organization,view,id,data,writable,dispatch,studio}:{organization:string;view:"leads"|"opportunities"|"contacts";id:string;data:CommercialData;writable:boolean;dispatch:(command:CommercialCommand)=>Promise<unknown>;studio:boolean}) {
  const [pending,setPending]=useState(false);
  const [message,setMessage]=useState("");
  const deal = view === "opportunities" ? data.rows[0] as Negotiation : undefined;
  return <>
    {Boolean(data.relatedDeals.length||data.relatedDocuments.length||data.relatedContacts.length)&&<section className="sa-card" aria-label="Registros relacionados"><h2>Registros relacionados</h2>
      <ul className="commercial-rows">{data.relatedDeals.map(item=><li key={item.id}><Link href={commercialUrl(organization,"opportunities",{id:item.id})} prefetch={false}>{item.title}</Link>{item.next_contact&&<span>Próximo retorno · {displayDate(item.next_contact)}</span>}{item.next_action&&<p>{item.next_action}</p>}</li>)}
      {data.relatedDocuments.map(item=><li key={item.id}><Link href={commercialUrl(organization,studio?"proposals":"documents",{id:item.id})} prefetch={false}>{item.title}</Link></li>)}
      {data.relatedContacts.filter(person=>person.id!==id).map(person=><li key={person.id}><Link href={commercialUrl(organization,"contacts",{id:person.id})} prefetch={false}>{person.name}</Link><span>Contato da mesma empresa</span></li>)}</ul>
    </section>}
    <History organization={organization} members={data.members} values={data.entries}/>
    {writable&&<details className="sa-card"><summary>Registrar nota ou resposta</summary><form className="sa-form" onSubmit={async event=>{
      event.preventDefault();if(pending)return;
      const form=event.currentTarget, values=new FormData(form);
      setPending(true);setMessage("");
      try {
        await dispatch({action:"activity",id,resource:view==="leads"?"lead":view==="contacts"?"contact":"deal",kind:values.get("kind")==="response"?"response":"note",note:String(values.get("note")??"")});
        form.reset();setMessage("Atividade registrada.");
      } catch {setMessage("A atividade não foi registrada. Confira a mensagem acima.");}
      finally {setPending(false);}
    }}>
      <label>Tipo<select name="kind"><option value="note">Anotação</option><option value="response">Resposta recebida</option></select></label><label>Registro<textarea name="note" maxLength={500} required/></label>
      <Button type="submit" disabled={pending}>Salvar atividade</Button><span role="status">{message}</span>
    </form></details>}
    {!studio&&<CommercialAssistantTools organizationId={organization} canWrite={writable} leadId={view==="leads"?id:undefined} contactId={view==="contacts"?id:undefined} crmId={deal?.crm_id} opportunityId={deal?.id}/>}
  </>;
}

export function CommercialWorkspace({organization,role,view,record,deal,contact,offer,essential,openOnly,studioContacts=false,initialReturns}:Props) {
  const [loaded,setLoaded]=useState<{query:string;data:CommercialData}>();
  const [failure,setFailure]=useState("");
  const [writeFailure,setWriteFailure]=useState("");
  const [loading,setLoading]=useState(true);
  const [revisions,setRevisions]=useState(0);
  const [page,setPage]=useState(1);
  const [conditions,setConditions]=useState<Record<string,string>>({});
  const [settings,setSettings]=useState<ViewSettings>(openOnly?{...initialSettings,outcome:"open"}:initialSettings);
  const [studioTab,setStudioTab]=useState<"contacts"|"returns">("contacts");
  const [studioReturns,setStudioReturns]=useState<StudioReturnsSnapshot|null>(initialReturns??null);
  const writable=role!=="viewer";
  const path=`/api/v1/organizations/${organization}/commercial`;
  const refresh=useCallback(()=>setRevisions(previous=>previous+1),[]);
  const query = JSON.stringify({view,id:record,page,...conditions,...(view==="opportunities"?{
    funnel:settings.funnel,stage:settings.stage,status:openOnly?"open":settings.outcome,owner:settings.owner,sort:settings.sort,
    archive:!openOnly&&settings.archive?"true":undefined,favorite:settings.favorite?"true":undefined,
  }:{})});
  const data=loaded?.query===query?loaded.data:undefined;
  useEffect(()=>{
    const controller=new AbortController();
    const load=async()=>{
      setFailure("");setLoading(true);
      try {
        const params=new URLSearchParams();if(deal)params.set("deal",deal);if(contact)params.set("contact",contact);if(offer)params.set("offer","1");
        const result=await json<CommercialData>(params.size?`${path}?${params}`:path,{method:"PUT",body:query,signal:controller.signal});
        if(!controller.signal.aborted)setLoaded({query,data:result});
      } catch(error) {
        if(!controller.signal.aborted){
          if(error instanceof CommercialRequestError && [401,403,404].includes(error.status))setLoaded(undefined);
          setFailure(error instanceof Error?error.message:"Não foi possível carregar o espaço.");
        }
      } finally {if(!controller.signal.aborted)setLoading(false);}
    };
    queueMicrotask(()=>{if(!controller.signal.aborted)void load();});
    return ()=>controller.abort();
  },[path,query,revisions,deal,contact,offer]);

  async function dispatch(command:CommercialCommand) {
    setWriteFailure("");
    try {
      const result = await json<unknown>(path,{method:"POST",body:JSON.stringify(command)});
      refresh();return result;
    } catch(error) {
      if (command.action!=="link_vehicle") setWriteFailure(error instanceof Error?error.message:"Não foi possível salvar.");
      throw error;
    }
  }

  async function exportCsv() {
    setWriteFailure("");
    try {
      const response=await fetch(`${path}/export`,{method:"POST",headers:{"Content-Type":"application/json"},body:query});
      if (!response.ok) throw new Error(response.status===413?"Filtre a consulta para exportar até mil registros por vez.":"Não foi possível exportar estes registros.");
      const source=URL.createObjectURL(await response.blob());
      const link=document.createElement("a");link.href=source;link.download="saints-comercial.csv";link.click();
      window.setTimeout(()=>URL.revokeObjectURL(source),1000);
    } catch(error){setWriteFailure(error instanceof Error?error.message:"Não foi possível exportar.");}
  }

  const filtered=filterable.has(view)&&!record;
  const openReturnsCount=studioReturns?studioReturns.returns.filter(item=>item.status!=="completed").length:0;
  const workspaceContent=<div className="commercial-content" aria-busy={loading}>
    {openOnly&&<p><Link prefetch={false} href={commercialUrl(organization,"opportunities")}>Ver todas as negociações</Link></p>}
    {role==="viewer"&&<p role="status">Acesso somente para consulta.</p>}
    {filtered&&<form className="commercial-filters" onSubmit={event=>{
      event.preventDefault();const input=new FormData(event.currentTarget);
      setConditions(Object.fromEntries([...input].flatMap(([key,value])=>typeof value==="string"&&value.trim()?[[key,value.trim()]]:[])));setPage(1);
    }}>
      <label>{studioContacts?"Buscar por nome, WhatsApp ou placa":"Pesquisar pelo nome"}<input className="sa-input" name="q" maxLength={80} placeholder={studioContacts?"Ex.: Ana, (27) 99999-0000 ou ABC1D23":"Nome ou título"}/></label>
      {!essential&&view==="leads"&&<><label>Status<select className="sa-input" name="status"><option value="">Todos</option>{Object.entries(leadStates).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label><label>Segmento<input className="sa-input" name="segment" maxLength={80}/></label><label>Lista<input className="sa-input" name="list" maxLength={80}/></label></>}
      {!essential&&view==="opportunities"&&<><label>Funil<select className="sa-input" value={settings.funnel??""} onChange={event=>{setSettings({...settings,funnel:event.target.value||undefined,stage:undefined});setPage(1);}}><option value="">Todos</option>{data?.pipelines.map(model=><option value={model.id} key={model.id}>{model.name}</option>)}</select></label>
        <label>Etapa<select className="sa-input" value={settings.stage??""} onChange={event=>{setSettings({...settings,stage:event.target.value||undefined});setPage(1);}}><option value="">Todas</option>{[...new Set(data?.pipelines.filter(model=>!settings.funnel||model.id===settings.funnel).flatMap(model=>model.configuration.stages))].map(stage=><option key={stage}>{stage}</option>)}</select></label>
        {!openOnly&&<label>Situação<select className="sa-input" value={settings.outcome??""} onChange={event=>{const value=event.target.value;setSettings({...settings,outcome:value==="open"||value==="won"||value==="lost"?value:undefined});setPage(1);}}><option value="">Todas</option><option value="open">Em aberto</option><option value="won">Ganha</option><option value="lost">Perdida</option></select></label>}
        <label>Responsável<select className="sa-input" value={settings.owner??""} onChange={event=>{setSettings({...settings,owner:event.target.value||undefined});setPage(1);}}><option value="">Todos</option>{data?.members.map(member=><option key={member.id} value={member.id}>{member.label}</option>)}</select></label>
        <label className="checkbox"><input type="checkbox" checked={Boolean(settings.favorite)} onChange={event=>{setSettings({...settings,favorite:event.target.checked});setPage(1);}}/> Favoritos</label>
        {!openOnly&&<label className="checkbox"><input type="checkbox" checked={Boolean(settings.archive)} onChange={event=>{setSettings({...settings,archive:event.target.checked});setPage(1);}}/> Arquivados</label>}</>}
      {!essential&&(view==="leads"||view==="opportunities")&&<label>Tag<input className="sa-input" name="tag" maxLength={32}/></label>}
      {view==="contacts"&&!studioContacts&&<label>Empresa<select className="sa-input" name="company"><option value="">Todas</option>{data?.companies.map(company=><option key={company.id} value={company.id}>{company.name}</option>)}</select></label>}
      {!essential&&(view==="leads"||view==="contacts")&&<><label className="checkbox"><input type="checkbox" name="favorite" value="true"/> Favoritos</label><label className="checkbox"><input type="checkbox" name="archive" value="true"/> Arquivados</label></>}
      {view==="contacts"&&<label className="checkbox"><input type="checkbox" name="customer" value="true"/> Somente clientes</label>}
      <Button type="submit" variant="secondary">{studioContacts?"Buscar":"Aplicar filtros"}</Button>
      <Button type="reset" variant="secondary" onClick={()=>{setConditions({});setSettings(initialSettings);setPage(1);}}>Limpar</Button>
      {!essential&&writable&&(["leads","contacts","opportunities"].includes(view))&&<Button variant="secondary" onClick={exportCsv}>Exportar CSV</Button>}
    </form>}
    {writeFailure&&<p role="alert" className="commercial-error">{writeFailure}</p>}
    {failure&&<section className="sa-card"><p role="alert">{failure}</p><Button variant="secondary" onClick={refresh}>Tentar novamente</Button></section>}
    {!data&&loading&&<p role="status">Carregando registros…</p>}
    {data&&<>
      {view==="leads"&&<Leads essential={essential} organization={organization} record={record} data={data} dispatch={dispatch} writable={writable} canSetWeights={role==="owner"||role==="admin"}/>}
      {view==="opportunities"&&<Deals essential={essential} organization={organization} record={record} data={data} dispatch={dispatch} writable={writable} settings={settings} onSettings={next=>{setSettings(next);setPage(1);}}/>}
      {view==="contacts"&&<Contacts organization={organization} record={record} data={data} dispatch={dispatch} writable={writable} canDeleteHistory={role==="owner"||role==="admin"} studio={studioContacts} vehiclePage={page} onVehiclePage={setPage}/>}
      {(view==="documents"||view==="proposals")&&<Documents organization={organization} data={data} record={record} defaultDeal={deal} defaultContact={contact} dispatch={dispatch} refresh={refresh} writable={writable}/>}
      {view==="activities"&&<History organization={organization} values={data.rows as Activity[]} members={data.members}/>}
      {view==="follow-ups"&&<Returns organization={organization} data={data}/>}
      {record&&(view==="leads"||view==="opportunities"||view==="contacts")&&<Related organization={organization} view={view} id={record} data={data} writable={writable} dispatch={dispatch} studio={studioContacts}/>}
      {!record&&(page>1||data.more)&&<nav className="sa-actions" aria-label="Paginação comercial"><Button variant="secondary" disabled={page===1||loading} onClick={()=>setPage(page-1)}>Anterior</Button><span>Página {page}</span><Button variant="secondary" disabled={!data.more||loading} onClick={()=>setPage(page+1)}>Próxima</Button></nav>}
    </>}
  </div>;

  if (!studioContacts) return workspaceContent;

  const returnsBlock = studioReturns ? (
    <StudioReturnsPanel
      id="lista-retorno-manual"
      organizationId={organization}
      today={studioReturns.today}
      timeZone={studioReturns.timeZone}
      canWrite={studioReturns.canWrite}
      returns={studioReturns.returns}
      onReturnUpdated={updated =>
        setStudioReturns(previous =>
          previous
            ? {
                ...previous,
                returns: previous.returns.map(item => (item.id === updated.id ? updated : item)),
              }
            : previous,
        )
      }
    />
  ) : (
    <section className="returns-panel" aria-label="Lista de retorno manual">
      <h2>Lista de retorno manual</h2>
      <p role="status">A lista de retorno manual está indisponível neste ambiente.</p>
    </section>
  );

  return <div className="studio-contacts-shell">
    <div className="studio-contacts-tabs" role="group" aria-label="Alternar visualização de clientes e retornos">
      <button type="button" aria-pressed={studioTab==="contacts"} onClick={()=>setStudioTab("contacts")}>Clientes e veículos</button>
      <button type="button" aria-pressed={studioTab==="returns"} onClick={()=>setStudioTab("returns")}>Retornos ({openReturnsCount})</button>
    </div>
    <div className="studio-contacts-split" data-mode={studioTab==="contacts"?"split":"returns"}>
      {studioTab==="contacts"&&workspaceContent}
      {returnsBlock}
    </div>
  </div>;
}

function Returns({organization,data}:{organization:string;data:CommercialData}) {
  const leads=data.rows as (Item&{next_contact:string|null;next_action:string;status:keyof typeof leadStates})[];
  const groups = [["Hoje",leads.filter(row=>row.next_contact===data.today)],["Atrasados",leads.filter(row=>row.next_contact&&data.today&&row.next_contact<data.today)],["Agendados",leads.filter(row=>row.next_contact&&data.today&&row.next_contact>data.today)],["Sem data",leads.filter(row=>!row.next_contact)]] as const;
  return <><p><Link className="button secondary" prefetch={false} href={`/app?${new URLSearchParams({organization})}`}>Abrir agenda de negociações</Link></p>
    <div className="commercial-overview">{groups.map(([label,rows])=><section key={label} className="sa-card"><h2>{label}</h2>{rows.length?<ul className="commercial-rows">{rows.map(row=><li key={row.id}><Link href={commercialUrl(organization,"leads",{id:row.id})} prefetch={false}>{row.name}</Link><span>{row.next_contact?displayDate(row.next_contact):leadStates[row.status]}</span><p>{row.next_action||"Defina o próximo passo no lead."}</p></li>)}</ul>:<p>Nenhum lead nesta página.</p>}</section>)}</div></>;
}
