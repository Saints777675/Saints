"use client";
import { useActionState, useId, useState } from "react";
import { Button, Field } from "@/components/ui/controls";
import { submitFollowUp } from "./workflow-actions";

const openKinds=[["complete","Concluir retorno"],["reschedule","Reagendar"]] as const;
const outcomeKinds=[["won","Marcar como ganha"],["lost","Marcar como perdida"]] as const;
const closedKinds=[["reopen","Reabrir negociação"]] as const;
type Kind=typeof openKinds[number][0]|typeof outcomeKinds[number][0]|typeof closedKinds[number][0];

export function FollowUpControls({org,model,id,revision,request,closed,agenda=false}:{org:string;model:string;id:string;revision:number;request:string;closed:boolean;agenda?:boolean}){
  const controls=useId();
  const [choice,setChoice]=useState<{kind:Kind;revision:number}>();
  const kind=choice?.revision===revision?choice.kind:undefined;
  const [date,setDate]=useState("");
  const [note,setNote]=useState("");
  const [result,action,pending]=useActionState(submitFollowUp.bind(null,org,model,id,revision,request),{});
  function choose(next:Kind){
    if(kind===next){setChoice(undefined);return;}
    setChoice({kind:next,revision});
    setDate("");
    setNote("");
  }
  const actionButton=([value,label]:readonly [Kind,string])=><Button key={value} variant="secondary" className="sa-compact-action" aria-expanded={kind===value} aria-controls={controls} disabled={pending} onClick={()=>choose(value)}>{label}</Button>;
  return <>
    <div className="sa-actions">{(closed?closedKinds:openKinds).map(actionButton)}</div>
    {!closed&&!agenda&&<details><summary>Encerrar negociação</summary><div className="sa-actions">{outcomeKinds.map(actionButton)}</div></details>}
    <div id={controls}>
    {kind&&<form action={action} className="sa-form">
    <input type="hidden" name="kind" value={kind}/>
    {(kind==="complete"||kind==="reschedule")&&<Field label="Nova data do retorno" help={kind==="complete"?"Em branco, fica sem próximo passo.":""} name="date" type="date" min="1900-01-01" max="9999-12-31" required={kind==="reschedule"} value={date} onChange={e=>setDate(e.target.value)}/>}
    <label>Nota opcional<textarea name="note" maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/></label>
    <Button type="submit" disabled={pending}>{pending?"Registrando…":kind==="reschedule"?"Confirmar nova data":"Confirmar ação"}</Button>
    </form>}
    </div>
    <p role="status">{result.message}</p>
    {result.conflict&&<Button variant="secondary" onClick={()=>window.location.reload()}>Atualizar dados</Button>}
  </>;
}
