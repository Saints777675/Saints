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
    <h3>Prévia da proposta</h3>
    <p><strong>Pedido de origem</strong> · {draft.opportunityTitle}</p>
    <p>O título e a descrição inicial vêm do pedido de orçamento. Confira o texto e preencha os detalhes combinados com o cliente.</p>
    <Field {...bind("title")} label="Título da proposta" help="" required maxLength={120}/>
    <label>Serviço incluído<textarea {...bind("scope")} required maxLength={1500}/></label>
    <label>Itens da proposta<textarea {...bind("items")} placeholder="Ex.: instalação e teste de um ventilador." required maxLength={1500}/></label>
    <Field {...bind("amount")} label="Valor total em reais" help="Ex.: 180,00." inputMode="decimal" required maxLength={10}/>
    <Field {...bind("expires")} label="Validade" help="Último dia em que o preço e as condições serão válidos." type="date" min="1900-01-01" max="9999-12-31" required/>
    <label>Condições<textarea {...bind("terms")} placeholder="Ex.: materiais por conta do cliente." required maxLength={1000}/></label>
    <label className="checkbox"><input type="checkbox" name="confirmed" required/>Revisei os itens, o valor e as condições.</label>
    <Button type="submit" disabled={pending}>{pending?"Gravando…":"Salvar proposta"}</Button>
    <p role="status">{message}</p>
    {message==="Proposta salva no orçamento."&&<Link prefetch={false} href={url}>Ver proposta no orçamento</Link>}
  </form>;
}

export function OfferComposer({choices,selected}:{choices:Choice[];selected?:string}){
  const [state,action,pending]=useActionState(prepareOffer,{});
  return <section className="sa-card" id="oferta" tabIndex={-1}>
    <h2>Preparar proposta com IA</h2>
    <p>A Saints IA usa um modelo local e os dados do pedido para montar um rascunho. Você define preço, validade e condições.</p>
    {choices.length?<form action={action} className="sa-form">
      <label>Pedido de orçamento<select name="opportunity" defaultValue={selected??""} required>
        <option value="" disabled>Selecione um pedido</option>
        {choices.map(choice=><option key={choice.id} value={value(choice)}>{choice.title} · {choice.workspace}</option>)}
      </select></label>
      <Button type="submit" disabled={pending}>Preparar rascunho</Button>
      <p role="status">{pending?"Consultando orçamento e preparando rascunho…":state.error??(state.draft?"Pronto para revisar.":"")}</p>
    </form>:<p>Cadastre um pedido em <Link href="/app/crm" prefetch={false}>Orçamentos</Link> para preparar uma proposta.</p>}
    {state.draft&&<OfferEditor key={JSON.stringify(state.draft)} draft={state.draft}/>}
  </section>;
}
