"use client";
import { useActionState, useId, useState } from "react";
import Link from "next/link";
import { Button, Field } from "@/components/ui/controls";
import type { Opportunity } from "@/server/modules/crm/opportunities";
import { displayDate } from "./follow-ups";
import { submitOpportunity } from "./opportunity-actions";
import type { FollowUpEvent, Offer } from "@/server/modules/crm/workflow";
import { FollowUpControls } from "./FollowUpControls";
import { workspacePath } from "@/features/workspace/command-catalog";
import { commercialUrl } from "@/features/commercial/contracts";

const outcomes={open:"Aberta",won:"Ganha",lost:"Perdida"};
const eventNames={complete:"Retorno concluído",reschedule:"Retorno reagendado",won:"Negociação ganha",lost:"Negociação perdida",reopen:"Negociação reaberta"};

function OpportunityFields({stages,item,pending,request}:{stages:string[];item?:Opportunity;pending:boolean;request?:string}){
  const [title,setTitle]=useState(item?.title??"");
  const [contact,setContact]=useState(item?.contact??"");
  const [stage,setStage]=useState(item?stages.includes(item.stage)?item.stage:"":stages[0]);
  const [next,setNext]=useState(item?.next_contact??"");
  const [creationRequest] = useState(request);
  return <fieldset disabled={pending} className="sa-form">
    <legend>{item?"Editar orçamento":"Novo pedido de orçamento"}</legend>
    {creationRequest&&<input type="hidden" name="creation_request" value={creationRequest}/>}
    <Field name="title" label="Serviço solicitado" help="Ex.: Instalação de ventilador." required maxLength={90} value={title} onChange={event=>setTitle(event.target.value)}/>
    <Field name="contact" label="Contato do orçamento" help="Ex.: Beatriz Silva." required maxLength={90} value={contact} onChange={event=>setContact(event.target.value)}/>
    <label>Etapa da negociação<select name="stage" required value={stage} onChange={event=>setStage(event.target.value)}><option value="" disabled>Selecione uma etapa</option>{stages.map(option=><option key={option}>{option}</option>)}</select></label>
    <Field name="next_contact" label="Próximo retorno" help="Se deixar em branco, o pedido aparece em Sem data na agenda." type="date" min="1900-01-01" max="9999-12-31" value={next} onChange={event=>setNext(event.target.value)}/>
    <Button type="submit">{pending?"Salvando…":item?"Salvar alterações":"Salvar orçamento"}</Button>
  </fieldset>;
}

function OpportunityForm({organization,crm,stages,item,open,request}:{organization:string;crm:string;stages:string[];item?:Opportunity;open?:boolean;request?:string}){
  const [state,action,pending]=useActionState(submitOpportunity.bind(null,organization,crm,item?.id,item?.revision),{});
  const savedUrl=state.savedId&&`/app/crm/${crm}?organization=${organization}&opportunity=${state.savedId}#oportunidade-${state.savedId}`;
  return <>
    <details id={item?undefined:"novo-orcamento"} tabIndex={item?undefined:-1} open={open||undefined}>
      <summary>{item?`Editar ${item.title}`:"Cadastrar orçamento"}</summary>
      <form className="sa-form" action={action}>
        <OpportunityFields key={item?.revision??state.savedId} stages={stages} item={item} pending={pending} request={request}/>
        <p role="status">{state.error??(item&&state.savedId?"Orçamento atualizado.":null)}</p>
        {state.conflict&&<Button variant="secondary" onClick={()=>window.location.reload()}>Atualizar dados</Button>}
      </form>
    </details>
    {!item&&<div role="status">{savedUrl&&!state.error&&<div className="sa-card">
      <p>Orçamento salvo no seu espaço.</p>
      <div className="sa-actions"><Link className="button secondary sa-compact-action" href={savedUrl} prefetch={false}>Abrir orçamento</Link><Link className="button secondary sa-compact-action" href={workspacePath("/app#agenda",organization)} prefetch={false}>Ver agenda</Link></div>
    </div>}</div>}
  </>;
}

export function OpportunityBoard({organization,crm,stages,items,writable,selected,history,savedOffer,proposals,timeZone,start,creationRequest}:{organization:string;crm:string;stages:string[];items:(Opportunity&{request:string})[];writable:boolean;selected?:string;history:(Omit<FollowUpEvent,"actor_id"|"actor_name">&{actor:string})[]|null;savedOffer?:Offer|null;proposals?:{id:string;title:string}[]|null;timeZone:string;start?:boolean;creationRequest?:string}){
  const heading = useId();
  const timestamp=new Intl.DateTimeFormat("pt-BR",{timeZone,dateStyle:"short",timeStyle:"short"});
  const price=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"});
  return <section className="sa-card" aria-labelledby={heading} id="oportunidades">
    <h2 id={heading}>Pedidos de orçamento</h2>
    {selected&&!items.some(item=>item.id===selected)&&<p>O pedido solicitado está indisponível neste modelo.</p>}
    {items.length===0&&<p>Ainda não há orçamentos neste modelo. Ex.: Instalação de ventilador.</p>}
    {writable&&<OpportunityForm organization={organization} crm={crm} stages={stages} open={start||items.length===0} request={creationRequest}/>}
    {items.map(item=><article className="sa-deal" tabIndex={-1} id={"oportunidade-"+item.id} key={item.id}>
      <h3>{item.title}</h3><p>{item.contact} · {item.stage} · {outcomes[item.outcome]} · {displayDate(item.next_contact)}</p>
      {writable&&<Link className="button sa-compact-action" prefetch={false}
        href={commercialUrl(organization,"proposals",{new:true,deal:item.id})}>Preparar proposta</Link>}
      {writable&&<FollowUpControls org={organization} model={crm} id={item.id} revision={item.revision} request={item.request} closed={item.outcome!=="open"}/>}
      {writable&&<OpportunityForm organization={organization} crm={crm} stages={stages} item={item} open={item.id===selected}/>}
      <details><summary>Histórico de retornos</summary>
        {history===null?<p>Histórico temporariamente indisponível.</p>:<ul className="sa-list">
          {history.filter(entry=>entry.opportunity_id===item.id).map(entry=><li key={entry.id}>
            {eventNames[entry.kind]} · {entry.actor} · {timestamp.format(new Date(entry.occurred_at))}
            {entry.next_contact&&<p>Próximo retorno · {displayDate(entry.next_contact)}</p>}{entry.note&&<p>{entry.note}</p>}
          </li>)}
          {!history.some(entry=>entry.opportunity_id===item.id)&&<li>Nenhum retorno registrado.</li>}
        </ul>}
      </details>
      <div className="sa-links">
        {writable&&<Link className="button secondary sa-compact-action" prefetch={false} href={`/app/assistant?offer=${organization}:${crm}:${item.id}#oferta`}>Preparar proposta com IA</Link>}
        {item.id!==selected&&<Link prefetch={false} href={`/app/crm/${crm}?organization=${organization}&opportunity=${item.id}#oferta-${item.id}`}>Consultar proposta</Link>}
      </div>
      {item.id===selected&&<section className="sa-card" tabIndex={-1} id={"oferta-"+item.id}><h4>Proposta do orçamento</h4>
        {proposals===null&&<p>As propostas salvas estão temporariamente indisponíveis.</p>}
        {Boolean(proposals?.length)&&<ul className="sa-list">{proposals?.map(proposal=><li key={proposal.id}>
          <Link prefetch={false} href={commercialUrl(organization,"proposals",{id:proposal.id})}>{proposal.title}</Link>
        </li>)}</ul>}
        {savedOffer?<><strong>{savedOffer.title}</strong><p className="sa-pre">{savedOffer.scope}</p><p className="sa-pre">{savedOffer.items}</p>
          <p>{price.format(savedOffer.amount_cents/100)} · Válida até {displayDate(savedOffer.expires_on)}</p><p className="sa-pre">{savedOffer.terms}</p></>
          :!proposals?.length&&proposals!==null&&<p>{savedOffer===null?"Ainda não há uma proposta para este pedido.":"A proposta está indisponível neste momento."}</p>}
      </section>}
    </article>)}
  </section>;
}
