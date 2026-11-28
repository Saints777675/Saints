"use client";
import { useRef,useState } from "react";
import { Button } from "@/components/ui/controls";
import { knowledge,localAssistant } from "./knowledge";
type Message={role:"Você"|"Saints AI";text:string};
export function Assistant({server=false}:{server?:boolean}={}){
 const [messages,setMessages]=useState<Message[]>([]),[question,setQuestion]=useState(""),[pending,setPending]=useState(false),[error,setError]=useState("");
 const active=useRef(false);
 async function ask(text:string){
  const value=text.trim();
  if(active.current)return;
  if(!value || value.length>500){setError("Escreva uma pergunta de até 500 caracteres.");return;}
  if(messages.length>=40){setError("Limite da sessão atingido. Limpe a conversa para continuar.");return;}
  active.current=true;setPending(true);setError("");setQuestion("");
  setMessages(current=>[...current,{role:"Você",text:value}]);
  try{
   let answer:string;
   if(server){
    const response=await fetch("/api/v1/assistant/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({question:value}),signal:AbortSignal.timeout(8000)});
    const result=await response.json();
    if(!response.ok){setError(result.error?.message||"Não foi possível responder.");return;}
    answer=result.data.answer;
   }else answer=await localAssistant.answer(value);
   setMessages(current=>[...current,{role:"Saints AI",text:answer}]);
  }
  catch{setError("Não foi possível responder. Tente novamente.");}
  finally{active.current=false;setPending(false);}
 }
 return <><h1>Saints AI</h1><p>Assistente demonstrativa. As respostas vêm da base local da Saints.</p>
 <div className="sa-card"><h2>Perguntas sugeridas</h2><div className="sa-row">{knowledge.slice(0,7).map(([title])=><Button variant="secondary" key={title} disabled={pending} onClick={()=>void ask(title)}>{title}</Button>)}</div></div>
 <section className="sa-card" aria-label="Conversa"><h2>Conversa</h2><div role="log" aria-live="polite">
 {messages.length===0 && <p>Escolha uma pergunta ou escreva a sua.</p>}
 {messages.map(({role,text},index)=><article className="sa-deal" key={index}><strong>{role}</strong><p>{text}</p></article>)}
 {pending && <p>Buscando na base local…</p>}</div>
 <form className="sa-form" onSubmit={event=>{event.preventDefault();void ask(question);}}><label>Sua pergunta<textarea value={question} onChange={event=>setQuestion(event.target.value)} maxLength={500} required/></label>
 <p role="status">{error}</p><div className="sa-row"><Button type="submit" disabled={pending}>Enviar</Button><Button variant="secondary" disabled={pending||!messages.length} onClick={()=>{setMessages([]);setError("");}}>Limpar conversa</Button></div></form></section></>;
}
