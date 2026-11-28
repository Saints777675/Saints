"use client";
import { useActionState, useState } from "react";
import { Button, Field } from "@/components/ui/controls";
import { submitFollowUp } from "./workflow-actions";

const openKinds=[["complete","Concluir retorno"],["reschedule","Reagendar"],["won","Marcar como ganha"],["lost","Marcar como perdida"]] as const;
const closedKinds=[["reopen","Reabrir negociação"]] as const;

export function FollowUpControls({org,model,id,revision,request,closed}:{org:string;model:string;id:string;revision:number;request:string;closed:boolean}){
  const choices=closed?closedKinds:openKinds;
  const [kind,setKind]=useState<string>(choices[0][0]);
  const [date,setDate]=useState("");
  const [note,setNote]=useState("");
  const [message,action,pending]=useActionState(submitFollowUp.bind(null,org,model,id,revision,request),"");
  return <form action={action} className="sa-form">
    <label>Ação de acompanhamento<select aria-label="Ação de acompanhamento" name="kind" value={kind} onChange={e=>setKind(e.target.value)} disabled={pending}>
      {choices.map(([value,label])=><option key={value} value={value}>{label}</option>)}
    </select></label>
    {(kind==="complete"||kind==="reschedule")&&<Field label="Nova data do retorno" help={kind==="complete"?"Em branco, fica sem próximo passo.":""} name="date" type="date" min="1900-01-01" max="9999-12-31" required={kind==="reschedule"} value={date} onChange={e=>setDate(e.target.value)}/>}
    <label>Nota opcional<textarea name="note" maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/></label>
    <Button type="submit" disabled={pending}>{pending?"Registrando…":"Registrar ação"}</Button>
    <p role="status">{message}</p>
  </form>;
}
