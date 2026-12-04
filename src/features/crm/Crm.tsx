"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Button,Field } from "@/components/ui/controls";
import { configuration,initial,suggestion,templates,type Configuration } from "./templates";
import { sampleDeals as samples,type DemoDeal as Deal } from "./samples";
import { setDemoSession, useDemoSession } from "./demo-session";
import { workspacePath } from "@/features/workspace/command-catalog";
type Organization={id:string;name:string;role:string};
export function Crm({organizations=[],view,demo=false}:{organizations?:Organization[];view?:"new"|"templates";demo?:boolean}={}){
 const {model:active,deals}=useDemoSession();
 const [draft,setDraft]=useState<Configuration|null>(null);
 const [query,setQuery]=useState(""),[message,setMessage]=useState("");
 const [editing,setEditing]=useState<Deal|null>(null),[removing,setRemoving]=useState("");
 const writable=organizations.filter(item=>item.role!=="viewer");
 const [destination,setDestination]=useState(writable.length===1?writable[0].id:"");
 const [saving,setSaving]=useState(false);
 const [savedHref,setSavedHref]=useState("");
 const setDeals=(change:Deal[]|((current:Deal[])=>Deal[]))=>setDemoSession(current=>({
  ...current,deals:typeof change==="function"?change(current.deals):change,
 }));
 const filtered=deals.filter(deal=>[deal.title,deal.contact,deal.company].join(" ").toLocaleLowerCase().includes(query.toLocaleLowerCase().trim()));
 function preview(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  const form=new FormData(event.currentTarget);
  const take=(key:string)=>String(form.get(key)??"");
  const split=(key:string)=>take(key).split(",").map(word=>word.trim()).filter(Boolean);
  const parsed=configuration.safeParse({...initial,name:take("name"),segment:take("segment"),goal:take("goal"),fields:split("fields"),stages:split("stages")});
  if(!parsed.success){setMessage("Confira nome, segmento, campos e etapas. Use até oito nomes distintos por lista.");return;}
  setDraft(parsed.data);setMessage("Prévia disponível.");
 }
 function saveDeal(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(!editing)return;
  const record={...editing,title:editing.title.trim(),contact:editing.contact.trim(),company:editing.company.trim()};
  if(!record.title){setMessage("Informe o título da oportunidade.");return;}
  setDeals(current=>current.some(item=>item.id===record.id)?current.map(item=>item.id===record.id?{...record,history:[...record.history,"Dados editados"]}:item):[...current,record]);
  setEditing(null);setMessage("Oportunidade salva na demonstração.");
 }
 function simulateFollowUp(event:FormEvent<HTMLFormElement>,item:Deal){
  event.preventDefault();
  const form=new FormData(event.currentTarget);
  const kind=form.get("follow-up");
  const date=String(form.get("return-date")??"");
  if(kind==="reschedule"&&!date){setMessage("Escolha a nova data do retorno.");return;}
  const labels={complete:"Retorno concluído",reschedule:"Retorno reagendado",won:"Negociação ganha",lost:"Negociação perdida",reopen:"Negociação reaberta"};
  if(typeof kind!=="string"||!Object.hasOwn(labels,kind))return;
  const outcome=kind==="won"||kind==="lost"?kind:undefined;
  const annotation=String(form.get("follow-up-note")??"").trim();
  const line=[labels[kind as keyof typeof labels],"Você",annotation].filter(Boolean).join(" · ");
  setDeals(current=>current.map(deal=>deal.id===item.id?{...deal,outcome,nextContact:kind==="complete"||kind==="reschedule"?date:"",history:[...deal.history,line]}:deal));
  setMessage("Acompanhamento registrado na demonstração.");
  event.currentTarget.reset();
 }
 async function confirmModel(){
  if(!draft || saving) return;
  if(!demo&&!writable.length){setMessage("Você precisa de permissão de edição para criar um modelo.");return;}
  if(!demo&&!destination){setMessage("Escolha o espaço para salvar o modelo.");return;}
  if(destination){
   setSaving(true);
   try{
    const response=await fetch("/api/v1/organizations/"+destination+"/crm",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(draft)});
    const result=await response.json();
    if(!response.ok){setMessage(result.error?.message||"Falha ao salvar o modelo.");return;}
    setSavedHref(`/app/crm/${result.data.id}?organization=${destination}#oportunidades`);
   }catch{setMessage("A conexão ficou indisponível. Tente novamente.");return;}
   finally{setSaving(false);}
  }
  if(!destination) setDemoSession(()=>({model:draft,deals:[]}));
  setEditing(null);setRemoving("");setDraft(null);
  setMessage(destination?"Modelo salvo no seu espaço. Abra o modelo para cadastrar um orçamento.":"Modelo de exemplo salvo nesta sessão. Simule um cadastro para experimentar.");
 }
 return <><h1>{view==="new"?"Criar CRM":view==="templates"?"Templates de CRM":"Explorar com dados fictícios"}</h1>
 <p>{demo?"Explore os pedidos de exemplo e simule um cadastro neste navegador.":"Personalize o modelo que organiza seus clientes, pedidos de orçamento e etapas."}</p>
 <p role="status">{message}</p>
 {savedHref&&<div className="sa-links"><Link href={savedHref} prefetch={false}>Abrir modelo salvo</Link></div>}
 {organizations.length>0 && <div className="sa-links"><Link href={workspacePath("/app/crm/saved",destination||organizations[0]?.id)} prefetch={false}>Modelos salvos</Link></div>}
 <details className="sa-card" open={view==="new"||view==="templates"?true:undefined}><summary>Criar CRM por template</summary>
 <form className="sa-form" onSubmit={preview}>
  <Field name="name" label="Nome do CRM" help="" required maxLength={80}/>
  <label>Template e segmento<select name="segment" onChange={event=>{
   const fields=event.currentTarget.form?.elements.namedItem("fields") as HTMLInputElement|null;
   if(fields) fields.value=templates.find(([name])=>name===event.currentTarget.value)?.[1]??"Contato";
  }}>{templates.map(([name])=><option key={name}>{name}</option>)}</select></label>
  <Field name="goal" label="Objetivo" help="" maxLength={140}/>
  <Field name="fields" label="Campos" defaultValue={initial.fields.join(", ")} help="Separe os nomes por vírgula." required maxLength={330}/>
  <Field name="stages" label="Etapas" defaultValue={initial.stages.join(", ")} help="Separe as etapas por vírgula." required maxLength={330}/>
  <Button type="submit">Gerar prévia</Button>
 </form></details>
 <details className="sa-card"><summary>Descrever CRM em linguagem natural</summary>
 <form className="sa-form" onSubmit={event=>{
  event.preventDefault();const prompt=String(new FormData(event.currentTarget).get("prompt")??"").trim();
  if(prompt.length<10){setMessage("Descreva a necessidade em pelo menos 10 caracteres.");return;}
  const parsed=configuration.safeParse(suggestion(prompt));
  if(parsed.success){setDraft(parsed.data);setMessage("Sugestão local gerada a partir dos templates.");}
 }}><label>O que você quer organizar?<textarea name="prompt" minLength={10} maxLength={400} required/></label><Button type="submit">Sugerir configuração</Button></form></details>
 {draft && <section className="sa-card"><h2>Prévia de {draft.name}</h2><p>{draft.segment} · {draft.goal || "Objetivo em aberto"}</p><ul className="sa-list">
 <li>Campos · {draft.fields.join(", ")}</li><li>Etapas · {draft.stages.join(" → ")}</li><li>Entidades · {draft.entities.join(", ")}</li>
 <li>Visualizações · {draft.views.join(", ")}</li><li>Tarefas · {draft.tasks.join(", ")}</li><li>Indicadores · {draft.metrics.join(", ")}</li></ul>
 {writable.length>0 && <label>Workspace do modelo<select className="sa-input" value={destination} onChange={event=>setDestination(event.target.value)} disabled={saving}><option value="">Selecione o workspace</option>{writable.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
 <div className="sa-row"><Button disabled={saving} onClick={()=>void confirmModel()}>{saving?"Salvando…":"Confirmar CRM"}</Button><Button variant="secondary" disabled={saving} onClick={()=>setDraft(null)}>Descartar prévia</Button></div></section>}
 {demo&&<><div className="sa-card"><h2>{active.name}</h2><p>Campos do modelo · {active.fields.join(", ")}</p><div className="sa-row">
 <label>Pesquisar oportunidades <input className="sa-input" value={query} onChange={e=>setQuery(e.target.value)}/></label>
 <Button onClick={()=>setEditing({id:crypto.randomUUID(),title:"",contact:"",company:"",stage:0,note:"",history:[]})}>Nova oportunidade</Button>
 <Button variant="secondary" onClick={()=>{setDemoSession(()=>({model:initial,deals:samples}));setQuery("");setDraft(null);setEditing(null);setRemoving("");setMessage("Demonstração reiniciada.");}}>Reiniciar demonstração</Button></div></div>
 {editing && <form className="sa-card sa-form" onSubmit={saveDeal}>
 <h2>Oportunidade</h2>
 {([["title","Título"],["contact","Contato"],["company","Empresa"]] as const).map(([key,label])=><Field key={key} label={label} help="" maxLength={90} required={key==="title"} value={editing[key]} onChange={event=>setEditing({...editing,[key]:event.target.value})}/>)}
 <label>Etapa<select aria-label="Etapa" value={editing.stage} onChange={event=>setEditing({...editing,stage:Number(event.target.value)})}>{active.stages.map((stage,index)=><option key={stage} value={index}>{stage}</option>)}</select></label>
 <Field label="Próximo retorno" help="Escolha uma data para retomar a conversa." type="date" value={editing.nextContact??""} onChange={event=>setEditing({...editing,nextContact:event.target.value})}/>
 <label>Nota<textarea value={editing.note} maxLength={400} onChange={e=>setEditing({...editing,note:e.target.value})}/></label>
 <div className="sa-row"><Button type="submit">Salvar oportunidade</Button><Button variant="secondary" onClick={()=>setEditing(null)}>Cancelar</Button></div>
 </form>}
 <div className="sa-grid">{active.stages.map((stage,index)=><section className="sa-card" key={stage}><h2>{stage}</h2>
 {filtered.filter(item=>item.stage===index).length===0 && <p>Sem oportunidades nesta etapa.</p>}
 {filtered.filter(item=>item.stage===index).map(item=><article className="sa-deal" id={"oportunidade-"+item.id} key={item.id}><h3>{item.title}</h3><p>{[item.contact,item.company].filter(Boolean).join(" · ")}</p>
 {item.nextContact&&<p>Próximo retorno · {item.nextContact.split("-").reverse().join("/")}</p>}
 {item.outcome&&<p>Negociação {item.outcome==="won"?"ganha":"perdida"}</p>}
 {organizations.length===0&&<details><summary>Simular acompanhamento</summary>
 <form className="sa-form" onSubmit={event=>simulateFollowUp(event,item)}>
  <label>Ação de acompanhamento<select key={item.outcome??"open"} name="follow-up" aria-label="Ação de acompanhamento">
   {item.outcome?<option value="reopen">Reabrir negociação</option>:<>
   <option value="complete">Concluir retorno</option><option value="reschedule">Reagendar</option>
   <option value="won">Marcar como ganha</option><option value="lost">Marcar como perdida</option></>}
  </select></label>
  {!item.outcome&&<Field name="return-date" label="Nova data do retorno" help="Opcional ao concluir. Informe uma data para reagendar." type="date"/>}
  <label>Nota opcional<textarea name="follow-up-note" maxLength={500}/></label>
  <Button type="submit">Simular ação</Button>
 </form></details>}
 {item.note && <p>{item.note}</p>}<label>Etapa de {item.title}<select className="sa-input" value={item.stage} onChange={event=>{
  const next=Number(event.target.value);setDeals(current=>current.map(deal=>deal.id===item.id?{...deal,stage:next,history:[...deal.history,"Movida para "+active.stages[next]]}:deal));setMessage("Etapa atualizada.");
 }}>{active.stages.map((label,i)=><option key={label} value={i}>{label}</option>)}</select></label>
 <div className="sa-row"><Button variant="secondary" onClick={()=>{setEditing(item);setRemoving("");}}>Editar</Button><Button variant="secondary" onClick={()=>setRemoving(item.id)}>Excluir</Button></div>
 {removing===item.id && <div className="sa-row"><Button onClick={()=>{setDeals(current=>current.filter(deal=>deal.id!==item.id));if(editing?.id===item.id)setEditing(null);setRemoving("");setMessage("Oportunidade excluída.");}}>Confirmar exclusão</Button><Button variant="secondary" onClick={()=>setRemoving("")}>Manter</Button></div>}
 {item.history.length>0 && <details><summary>Histórico</summary><ul>{item.history.map((line,i)=><li key={i}>{line}</li>)}</ul></details>}</article>)}</section>)}</div>
 <section className="sa-card"><h2 id="crm-contacts">Contatos e empresas</h2><div className="sa-table" role="region" aria-labelledby="crm-contacts" tabIndex={0}><table><thead><tr><th scope="col">Contato</th><th scope="col">Empresa</th><th scope="col">Oportunidade</th></tr></thead><tbody>
 {filtered.map(item=><tr key={item.id}><td>{item.contact||"—"}</td><td>{item.company||"—"}</td><td>{item.title}</td></tr>)}
 </tbody></table></div></section></>}
 </>;
}
