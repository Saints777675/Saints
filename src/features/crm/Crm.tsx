"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Button,Field } from "@/components/ui/controls";
import { configuration,initial,suggestion,templates,type Configuration } from "./templates";
import { sampleDeals as samples,type DemoDeal as Deal } from "./samples";
type Organization={id:string;name:string;role:string};
export function Crm({organizations=[],view}:{organizations?:Organization[];view?:"new"|"templates"}={}){
 const [active,setActive]=useState(initial),[draft,setDraft]=useState<Configuration|null>(null);
 const [deals,setDeals]=useState(samples),[query,setQuery]=useState(""),[message,setMessage]=useState("");
 const [editing,setEditing]=useState<Deal|null>(null),[removing,setRemoving]=useState("");
 const writable=organizations.filter(item=>item.role!=="viewer");
 const [destination,setDestination]=useState(writable.length===1?writable[0].id:"");
 const [saving,setSaving]=useState(false);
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
 async function confirmModel(){
  if(!draft || saving) return;
  if(writable.length && !destination){setMessage("Escolha o workspace para salvar o modelo.");return;}
  if(destination){
   setSaving(true);
   try{
    const response=await fetch("/api/v1/organizations/"+destination+"/crm",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(draft)});
    if(!response.ok){const result=await response.json();setMessage(result.error?.message||"Falha ao salvar o modelo.");return;}
   }catch{setMessage("A conexão ficou indisponível. Tente novamente.");return;}
   finally{setSaving(false);}
  }
  setActive(draft);setDeals([]);setEditing(null);setRemoving("");setDraft(null);
  setMessage(destination?"Modelo salvo no workspace. Os contatos de exemplo ficam nesta sessão.":"CRM criado para esta sessão.");
 }
 return <><h1>{view==="new"?"Criar CRM":view==="templates"?"Templates de CRM":"Meu CRM"}</h1><p>Experimente modelos e acompanhe oportunidades fictícias nesta sessão.</p>
 {organizations.length>0 && <div className="sa-links"><Link href="/app/crm/saved" prefetch={false}>Modelos salvos</Link></div>}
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
 <div className="sa-card"><h2>{active.name}</h2><p>Campos do modelo · {active.fields.join(", ")}</p><div className="sa-row">
 <label>Pesquisar oportunidades <input className="sa-input" value={query} onChange={e=>setQuery(e.target.value)}/></label>
 <Button onClick={()=>setEditing({id:crypto.randomUUID(),title:"",contact:"",company:"",stage:0,note:"",history:[]})}>Nova oportunidade</Button>
 <Button variant="secondary" onClick={()=>{setActive(initial);setDeals(samples);setQuery("");setDraft(null);setEditing(null);setRemoving("");setMessage("Demonstração reiniciada.");}}>Reiniciar demonstração</Button></div></div>
 {editing && <form className="sa-card sa-form" onSubmit={saveDeal}>
 <h2>Oportunidade</h2>
 {([["title","Título"],["contact","Contato"],["company","Empresa"]] as const).map(([key,label])=><Field key={key} label={label} help="" maxLength={90} required={key==="title"} value={editing[key]} onChange={event=>setEditing({...editing,[key]:event.target.value})}/>)}
 <label>Nota<textarea value={editing.note} maxLength={400} onChange={e=>setEditing({...editing,note:e.target.value})}/></label>
 <div className="sa-row"><Button type="submit">Salvar oportunidade</Button><Button variant="secondary" onClick={()=>setEditing(null)}>Cancelar</Button></div>
 </form>}
 <p role="status">{message}</p>
 <div className="sa-grid">{active.stages.map((stage,index)=><section className="sa-card" key={stage}><h2>{stage}</h2>
 {filtered.filter(item=>item.stage===index).length===0 && <p>Sem oportunidades nesta etapa.</p>}
 {filtered.filter(item=>item.stage===index).map(item=><article className="sa-deal" key={item.id}><h3>{item.title}</h3><p>{[item.contact,item.company].filter(Boolean).join(" · ")}</p>
 {item.note && <p>{item.note}</p>}<label>Etapa de {item.title}<select className="sa-input" value={item.stage} onChange={event=>{
  const next=Number(event.target.value);setDeals(current=>current.map(deal=>deal.id===item.id?{...deal,stage:next,history:[...deal.history,"Movida para "+active.stages[next]]}:deal));setMessage("Etapa atualizada.");
 }}>{active.stages.map((label,i)=><option key={label} value={i}>{label}</option>)}</select></label>
 <div className="sa-row"><Button variant="secondary" onClick={()=>{setEditing(item);setRemoving("");}}>Editar</Button><Button variant="secondary" onClick={()=>setRemoving(item.id)}>Excluir</Button></div>
 {removing===item.id && <div className="sa-row"><Button onClick={()=>{setDeals(current=>current.filter(deal=>deal.id!==item.id));if(editing?.id===item.id)setEditing(null);setRemoving("");setMessage("Oportunidade excluída.");}}>Confirmar exclusão</Button><Button variant="secondary" onClick={()=>setRemoving("")}>Manter</Button></div>}
 {item.history.length>0 && <details><summary>Histórico</summary><ul>{item.history.map((line,i)=><li key={i}>{line}</li>)}</ul></details>}</article>)}</section>)}</div>
 <section className="sa-card"><h2 id="crm-contacts">Contatos e empresas</h2><div className="sa-table" role="region" aria-labelledby="crm-contacts" tabIndex={0}><table><thead><tr><th scope="col">Contato</th><th scope="col">Empresa</th><th scope="col">Oportunidade</th></tr></thead><tbody>
 {filtered.map(item=><tr key={item.id}><td>{item.contact||"—"}</td><td>{item.company||"—"}</td><td>{item.title}</td></tr>)}
 </tbody></table></div></section>
 </>;
}
