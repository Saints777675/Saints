"use client";

import { useActionState, useState, type ChangeEvent } from "react";
import { Button, Field } from "@/components/ui/controls";
import { saveBusinessProfile } from "./business-profile-action";
import type { BusinessProfile } from "./business-profile";

export function BusinessProfileForm({organization,profile,editable,available,shortcutsAvailable}:{
  organization:string;profile:BusinessProfile;editable:boolean;available:boolean;shortcutsAvailable:boolean;
}) {
  const [message,action,pending]=useActionState(saveBusinessProfile.bind(null,organization),"");
  const [draft,setDraft]=useState(profile);
  function field(name: keyof BusinessProfile) {
    return {
      name, value:draft[name], readOnly:!editable,
      onChange:(event:ChangeEvent<HTMLInputElement | HTMLTextAreaElement>)=>{
        const value=event.currentTarget.value;
        setDraft(previous=>({...previous,[name]:value}));
      },
    };
  }
  return <form className="sa-form" action={action}>
    <Field {...field("business_name")} label="Nome do negócio" help="" maxLength={100} minLength={2} required/>
    <label>Horário de atendimento<textarea {...field("hours")} maxLength={300} rows={2}/></label>
    <label>Serviços e preços<textarea {...field("services")} maxLength={2000} rows={3}/></label>
    <label>Formas de pagamento aceitas<textarea {...field("payment")} maxLength={500} rows={2}/></label>
    {shortcutsAvailable && <>
      <Field {...field("pix_key")} label="Chave Pix" help="Cadastre a chave que a equipe pode compartilhar com clientes." maxLength={77}/>
      <Field {...field("location")} label="Localização ou endereço" help="" maxLength={300}/>
      <label>Instruções ou link de agendamento<textarea {...field("scheduling")} maxLength={400} rows={2}/></label>
    </>}
    {available&&!shortcutsAvailable&&<p>Os campos de respostas rápidas aguardam a atualização do banco.</p>}
    {!available&&<p role="status">A edição dos dados da empresa está indisponível neste ambiente.</p>}
    {message&&<p role="status">{message}</p>}
    {editable&&<Button type="submit" disabled={pending}>{pending?"Salvando…":"Salvar dados da empresa"}</Button>}
  </form>;
}
