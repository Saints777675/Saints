"use client";
import { useActionState, useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/controls";
import { feedbackCategories } from "./catalog";
import { submitFeedback } from "./feedback-actions";
export function Feedback({demo}:{demo:boolean}){
 const id = useId();
 const [result,setResult]=useState("");
 const [delivery,action,pending]=useActionState(submitFeedback,"");
 function preview(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  const data=new FormData(event.currentTarget), message=String(data.get("message")??"").trim();
  setResult(message.length>=10?`${data.get("category")} · ${data.get("rating")||"Sem nota"}\n${message}`:"Escreva pelo menos 10 caracteres.");
 }
 return <><h1>Feedback</h1><p>{demo?"Prepare um comentário e confira a prévia na demonstração.":"Registre uma sugestão, avaliação ou relato no seu workspace."}</p>
 <form className="sa-card sa-form" action={demo?undefined:action} onSubmit={demo?preview:undefined}>
  <div><label htmlFor={id+"-category"}>Categoria</label><select id={id+"-category"} name="category">{feedbackCategories.map(type=><option key={type}>{type}</option>)}</select></div>
  <div><label htmlFor={id+"-rating"}>Avaliação (opcional)</label><select id={id+"-rating"} name="rating"><option value="">Sem nota</option>{[1,2,3,4,5].map(value=><option key={value} value={value}>{value} de 5</option>)}</select></div>
  <label>Comentário<textarea name="message" minLength={10} maxLength={1000} required/></label>
  <Button type="submit" disabled={pending}>{pending?"Registrando…":demo?"Pré-visualizar comentário":"Enviar feedback"}</Button>
  <p role="status">{delivery}</p>
 </form>
 {result&&<div role="status" className="sa-card"><h2>Prévia demonstrativa</h2><p className="sa-pre">{result}</p><p>O comentário fica nesta página.</p></div>}</>;
}
