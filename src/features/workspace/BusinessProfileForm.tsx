"use client";

import { useActionState } from "react";
import { Button, Field } from "@/components/ui/controls";
import { saveBusinessProfile } from "./business-profile-action";

export type BusinessProfile = {business_name:string;hours:string;services:string;payment:string};

export function BusinessProfileForm({organization,profile,editable,available}:{organization:string;profile:BusinessProfile;editable:boolean;available:boolean}) {
  const [message,action,pending]=useActionState(saveBusinessProfile.bind(null,organization),"");
  return <form className="sa-form" action={action}>
    <Field name="business_name" label="Nome do negócio" help="" defaultValue={profile.business_name} maxLength={100} minLength={2} required readOnly={!editable}/>
    <label>Horário de atendimento<textarea name="hours" defaultValue={profile.hours} maxLength={300} rows={2} readOnly={!editable}/></label>
    <label>Serviços e preços<textarea name="services" defaultValue={profile.services} maxLength={2000} rows={3} readOnly={!editable}/></label>
    <label>Formas de pagamento aceitas<textarea name="payment" defaultValue={profile.payment} maxLength={500} rows={2} readOnly={!editable}/></label>
    {!available&&<p role="status">A edição dos dados da empresa está indisponível neste ambiente.</p>}
    {message&&<p role="status">{message}</p>}
    {editable&&<Button type="submit" disabled={pending}>{pending?"Salvando…":"Salvar dados da empresa"}</Button>}
  </form>;
}
