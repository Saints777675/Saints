"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { Button,Field } from "@/components/ui/controls";
import { prepareOffer,submitOffer,type OfferDraft } from "@/features/crm/workflow-actions";

type Choice={org:string;crm_id:string;id:string;title:string;workspace:string};
const value=(choice:Choice)=>[choice.org,choice.crm_id,choice.id].join(":");

function OfferEditor({draft}:{draft:OfferDraft}){
  const [fields,setFields]=useState(draft);
  const [message,action,pending]=useActionState(submitOffer.bind(null,draft.target),"");
  const bind=(name:"title"|"scope"|"items"|"amount"|"expires"|"terms")=>({
    name,value:fields[name],onChange:(event:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement>)=>setFields(current=>({...current,[name]:event.target.value})),
  });
  const url=`/app/crm/${draft.target.model}?organization=${draft.target.org}&opportunity=${draft.target.opportunity}#oferta-${draft.target.opportunity}`;
  return <form className="sa-form" action={action}>
    <h3>Prévia da oferta</h3>
    <p>Complete os campos com o escopo e as condições combinadas com o cliente.</p>
    <Field {...bind("title")} label="Título da oferta" help="" required maxLength={120}/>
    <label>Escopo<textarea {...bind("scope")} required maxLength={1500}/></label>
    <label>Itens da oferta<textarea {...bind("items")} required maxLength={1500}/></label>
    <Field {...bind("amount")} label="Valor total em reais" help="" inputMode="decimal" required maxLength={10}/>
    <Field {...bind("expires")} label="Validade" help="" type="date" min="1900-01-01" max="9999-12-31" required/>
    <label>Condições<textarea {...bind("terms")} required maxLength={1000}/></label>
    <label className="checkbox"><input type="checkbox" name="confirmed" required/>Revisei os itens, o valor e as condições.</label>
    <Button type="submit" disabled={pending}>{pending?"Gravando…":"Salvar oferta no CRM"}</Button>
    <p role="status">{message}</p>
    {message==="Oferta salva no CRM."&&<Link prefetch={false} href={url}>Consultar oferta no CRM</Link>}
  </form>;
}

export function OfferComposer({choices,selected}:{choices:Choice[];selected?:string}){
  const [state,action,pending]=useActionState(prepareOffer,{});
  return <section className="sa-card" id="oferta">
    <h2>Montar oferta</h2>
    <p>A Saints IA prepara uma estrutura local para você revisar. Revise e preencha os dados comerciais.</p>
    {choices.length?<form action={action} className="sa-form">
      <label>Oportunidade<select aria-label="Oportunidade" name="opportunity" defaultValue={selected??""} required>
        <option value="" disabled>Selecione uma oportunidade</option>
        {choices.map(choice=><option key={choice.id} value={value(choice)}>{choice.title} · {choice.workspace}</option>)}
      </select></label>
      <Button type="submit" disabled={pending}>Preparar rascunho</Button>
      <p role="status">{pending?"Consultando oportunidade e preparando rascunho…":state.error??(state.draft?"Rascunho disponível para revisão.":"")}</p>
    </form>:<p>Crie uma oportunidade no CRM para montar uma oferta.</p>}
    {state.draft&&<OfferEditor key={JSON.stringify(state.draft)} draft={state.draft}/>}
  </section>;
}
