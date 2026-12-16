"use client";

import { useActionState, useState } from "react";
import { Button, Field } from "@/components/ui/controls";
import { saveBusinessProfile } from "./business-profile-action";
import type { ReviewedProspect } from "@/server/modules/organizations/capture";

export type BusinessProfile = {business_name:string;hours:string;services:string;payment:string;location?:string;
  whatsapp_number?:string;whatsapp_message?:string;capture_revision?:number};

export function BusinessProfileForm({organization,profile,editable,available,captureAvailable=false,prospects=[]}:{
  organization:string;profile:BusinessProfile;editable:boolean;available:boolean;captureAvailable?:boolean;prospects?:ReviewedProspect[];
}) {
  const [message,action,pending]=useActionState(saveBusinessProfile.bind(null,organization),"");
  const [draft,setDraft]=useState(profile);
  const [choice,setChoice]=useState("");
  const [imported,setImported]=useState(false);
  const fieldsOverLimit = [
    draft.business_name.length > 100 ? "nome do negócio" : "",
    draft.hours.length > 300 ? "horário de atendimento" : "",
    draft.services.length > 2000 ? "serviços e preços" : "",
    (draft.location?.length ?? 0) > 300 ? "endereço ou localização" : "",
  ].filter(Boolean);
  return <form className="sa-form" action={action}>
    {editable && prospects.length > 0 && <fieldset>
      <legend>Prévia revisada do prospect</legend>
      <label>Selecione a prévia<select value={choice} onChange={event => setChoice(event.currentTarget.value)}>
        <option value="">Selecione</option>
        {prospects.map((item,index) => <option value={item.id} key={item.id}>{item.business_name || "Prévia revisada " + (index + 1)}</option>)}
      </select></label>
      <Button variant="secondary" disabled={!choice || pending} onClick={() => {
        const selected = prospects.find(item => item.id === choice);
        if (!selected) return;
        setDraft(values => ({
          ...values, business_name: selected.business_name || values.business_name, hours: selected.hours || values.hours,
          services: selected.services || values.services, location: selected.location || values.location,
        }));
        setImported(true);
      }}>Importar da prévia do prospect</Button>
      {imported && <p role="status">{fieldsOverLimit.length > 0
        ? "Antes de salvar, reduza o texto de " + fieldsOverLimit.join(", ") + "."
        : "Dados copiados para o formulário. Revise e salve para continuar."}</p>}
    </fieldset>}
    <Field name="business_name" label="Nome do negócio" help="" value={draft.business_name} maxLength={100} minLength={2} required readOnly={!editable}
      onChange={event => setDraft({...draft,business_name:event.currentTarget.value})}/>
    <label>Horário de atendimento<textarea name="hours" value={draft.hours} maxLength={300} rows={2} readOnly={!editable}
      onChange={event => setDraft({...draft,hours:event.currentTarget.value})}/></label>
    <label>Serviços e preços<textarea name="services" value={draft.services} maxLength={2000} rows={3} readOnly={!editable}
      onChange={event => setDraft({...draft,services:event.currentTarget.value})}/></label>
    {captureAvailable && <>
      <Field name="location" label="Endereço ou localização" value={draft.location ?? ""} maxLength={300} readOnly={!editable}
        onChange={event => setDraft({...draft,location:event.currentTarget.value})} help="Aparece na página ao publicar."/>
      <Field name="whatsapp_number" label="Número de WhatsApp" value={draft.whatsapp_number ?? ""} maxLength={40} readOnly={!editable}
        onChange={event => setDraft({...draft,whatsapp_number:event.currentTarget.value})}
        type="tel" autoComplete="tel" help="Use + e o código do país. O número ficará disponível no botão público."/>
      <label>Mensagem inicial do WhatsApp<textarea name="whatsapp_message" value={draft.whatsapp_message ?? ""}
        onChange={event => setDraft({...draft,whatsapp_message:event.currentTarget.value})}
        maxLength={240} rows={2} readOnly={!editable}/></label>
    </>}
    <label>Formas de pagamento aceitas<textarea name="payment" value={draft.payment} maxLength={500} rows={2} readOnly={!editable}
      onChange={event => setDraft({...draft,payment:event.currentTarget.value})}/></label>
    {!available&&<p role="status">A edição dos dados da empresa está indisponível neste ambiente.</p>}
    {message&&<p role="status">{message}</p>}
    {editable&&<Button type="submit" disabled={pending}>{pending?"Salvando…":"Salvar dados da empresa"}</Button>}
  </form>;
}
