"use client";
import { useActionState, useId, useState } from "react";
import Link from "next/link";
import { Button, Field } from "@/components/ui/controls";
import type { Opportunity } from "@/server/modules/crm/opportunities";
import { displayDate } from "./follow-ups";
import { submitOpportunity } from "./opportunity-actions";
import type { FollowUpEvent, Offer } from "@/server/modules/crm/workflow";
import { FollowUpControls } from "./FollowUpControls";

const outcomes={open:"Aberta",won:"Ganha",lost:"Perdida"};
const eventNames={complete:"Retorno concluído",reschedule:"Retorno reagendado",won:"Negociação ganha",lost:"Negociação perdida",reopen:"Negociação reaberta"};

function OpportunityForm({organization,crm,stages,item}:{organization:string;crm:string;stages:string[];item?:Opportunity}){
  const [message,action,pending] = useActionState(submitOpportunity.bind(null,organization,crm,item?.id,item?.revision),"");
  const [title,setTitle]=useState(item?.title??"");
  const [contact,setContact]=useState(item?.contact??"");
  const [stage,setStage]=useState(item?stages.includes(item.stage)?item.stage:"":stages[0]);
  const [next,setNext]=useState(item?.next_contact??"");
  return <form className="sa-form" action={action}>
    <fieldset disabled={pending} className="sa-form">
      <legend>{item?"Editar oportunidade":"Nova oportunidade"}</legend>
      <Field name="title" label="Título" help="" required maxLength={90} value={title} onChange={event=>setTitle(event.target.value)}/>
      <Field name="contact" label="Contato" help="" required maxLength={90} value={contact} onChange={event=>setContact(event.target.value)}/>
      <label>Etapa<select aria-label="Etapa" name="stage" required value={stage} onChange={event=>setStage(event.target.value)}><option value="" disabled>Selecione uma etapa</option>{stages.map(option=><option key={option}>{option}</option>)}</select></label>
      <Field name="next_contact" label="Próximo retorno" help="Deixe vazio se ainda não houver data." type="date" min="1900-01-01" max="9999-12-31" value={next} onChange={event=>setNext(event.target.value)}/>
      <Button type="submit">{pending?"Salvando…":"Salvar oportunidade"}</Button>
    </fieldset>
    <p role="status">{message}</p>
  </form>;
}

export function OpportunityBoard({organization,crm,stages,items,writable,selected,history,savedOffer,timeZone}:{organization:string;crm:string;stages:string[];items:(Opportunity&{request:string})[];writable:boolean;selected?:string;history:(Omit<FollowUpEvent,"actor_id"|"actor_name">&{actor:string})[]|null;savedOffer?:Offer|null;timeZone:string}){
  const heading = useId();
  const timestamp=new Intl.DateTimeFormat("pt-BR",{timeZone,dateStyle:"short",timeStyle:"short"});
  const price=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"});
  return <section className="sa-card" aria-labelledby={heading} id="oportunidades">
    <h2 id={heading}>Oportunidades</h2>
    {selected&&!items.some(item=>item.id===selected)&&<p>A oportunidade solicitada está indisponível neste modelo.</p>}
    {items.length===0&&<p>Registre um pedido de orçamento para começar a acompanhar os retornos.</p>}
    {writable&&<details open={items.length===0||undefined}><summary>Cadastrar oportunidade</summary><OpportunityForm organization={organization} crm={crm} stages={stages}/></details>}
    {items.map(item=><article className="sa-deal" id={"oportunidade-"+item.id} key={item.id}>
      <h3>{item.title}</h3><p>{item.contact} · {item.stage} · {outcomes[item.outcome]} · {displayDate(item.next_contact)}</p>
      {writable&&<details><summary>Acompanhar {item.title}</summary><FollowUpControls key={item.revision} org={organization} model={crm} id={item.id} revision={item.revision} request={item.request} closed={item.outcome!=="open"}/></details>}
      {writable&&<details open={item.id===selected||undefined}><summary>Editar {item.title}</summary><OpportunityForm organization={organization} crm={crm} stages={stages} item={item}/></details>}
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
        {writable&&<Link prefetch={false} href={`/app/assistant?offer=${organization}:${crm}:${item.id}#oferta`}>Montar oferta com Saints IA</Link>}
        {item.id!==selected&&<Link prefetch={false} href={`/app/crm/${crm}?organization=${organization}&opportunity=${item.id}#oferta-${item.id}`}>Consultar oferta</Link>}
      </div>
      {item.id===selected&&<section className="sa-card" id={"oferta-"+item.id}><h4>Oferta no CRM</h4>
        {savedOffer?<><strong>{savedOffer.title}</strong><p className="sa-pre">{savedOffer.scope}</p><p className="sa-pre">{savedOffer.items}</p>
          <p>{price.format(savedOffer.amount_cents/100)} · Válida até {displayDate(savedOffer.expires_on)}</p><p className="sa-pre">{savedOffer.terms}</p></>
          :<p>{savedOffer===null?"Nenhuma oferta vinculada.":"A oferta está indisponível neste momento."}</p>}
      </section>}
    </article>)}
  </section>;
}
