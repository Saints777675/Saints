"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState,type FormEvent,type ReactNode } from "react";
import { Button,Field } from "@/components/ui/controls";
import type { Configuration } from "./templates";
import { crmParts,type CrmPart } from "./saved-navigation";

type Model={id:string;name:string;configuration:Configuration;revision:number};
export function SavedModel({organization,model,part,contacts,children}:{organization:{id:string;name:string;role:string};model:Model;part?:CrmPart;contacts?:string[];children?:ReactNode}){
  const router=useRouter();
  const [active,setActive]=useState(model),[pending,setPending]=useState(false),[confirm,setConfirm]=useState(false),[message,setMessage]=useState("");
  const base="/app/crm/saved?organization="+organization.id;
  async function apply(method:"PATCH"|"DELETE",configuration?:Configuration){
    if(pending) return;
    setPending(true);setMessage("");
    try{
      const response=await fetch(`/api/v1/organizations/${organization.id}/crm/${active.id}`,{
        method,headers:{"Content-Type":"application/json"},body:JSON.stringify({revision:active.revision,...(configuration?{configuration}:{})}),
      });
      const body=await response.json();
      if(!response.ok){setMessage(body.error?.message||"Falha ao atualizar o modelo.");return;}
      if(method==="DELETE"){router.replace(base);router.refresh();return;}
      setActive(body.data);setMessage("Modelo atualizado.");
    }catch{setMessage("A conexão ficou indisponível. Tente novamente.");}
    finally{setPending(false);setConfirm(false);}
  }
  function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const fields=new FormData(event.currentTarget);
    const stages=String(fields.get("stages")).split(",").map(stage=>stage.trim()).filter(Boolean);
    void apply("PATCH",{...active.configuration,name:String(fields.get("name")),goal:String(fields.get("goal")),stages});
  }
  const url="/app/crm/"+active.id;
  const query="?organization="+organization.id;
  const details=part==="contacts"?Array.from(new Set(contacts)):
    part==="pipeline"?active.configuration.stages:part==="tasks"?active.configuration.tasks:[];
  return <><h1>{active.name}</h1><p>{organization.name} · {active.configuration.segment} · Revisão {active.revision}</p>
    <nav aria-label="Seções do modelo" className="sa-links"><Link prefetch={false} href={url+query} aria-current={!part?"page":undefined}>Pedidos</Link>
      {crmParts.map(([name,key])=><Link prefetch={false} href={url+"/"+key+query} key={key} aria-current={part===key?"page":undefined}>{name}</Link>)}</nav>
    {children}
    {part==="settings"&&<section className="sa-card"><h2>Configuração do modelo</h2><ul className="sa-list"><li>Campos · {active.configuration.fields.join(", ")}</li><li>Etapas · {active.configuration.stages.join(" → ")}</li></ul></section>}
    {part&&part!=="settings"&&<section className="sa-card"><h2>{crmParts.find(([,key])=>key===part)?.[0]}</h2>
      {details.length?<ul className="sa-list">{details.map(item=><li key={item}>{item}</li>)}</ul>:<p>Este modelo ainda não tem itens nesta seção.</p>}</section>}
    {part==="settings"&&organization.role!=="viewer" && <form className="sa-card sa-form" onSubmit={save}>
      <Field name="name" label="Nome do modelo" help="" defaultValue={active.name} required maxLength={80}/>
      <Field name="goal" label="Objetivo do modelo" help="" defaultValue={active.configuration.goal} maxLength={140}/>
      <Field name="stages" label="Etapas do pedido" help="Separe os nomes por vírgula. Use até oito etapas diferentes." defaultValue={active.configuration.stages.join(", ")} required maxLength={330}/>
      <Button type="submit" disabled={pending}>Atualizar modelo</Button>
    </form>}
    <p role="status">{message}</p>
    {part==="settings"&&(organization.role==="owner"||organization.role==="admin") && <div className="sa-row">
      {!confirm?<Button variant="secondary" disabled={pending} onClick={()=>setConfirm(true)}>Excluir modelo</Button>:
        <><p>A exclusão também remove as oportunidades deste modelo.</p><Button disabled={pending} onClick={()=>void apply("DELETE")}>Confirmar exclusão do modelo</Button><Button variant="secondary" onClick={()=>setConfirm(false)}>Cancelar</Button></>}
    </div>}
    <div className="sa-links"><Link href={base} prefetch={false}>Voltar aos modelos salvos</Link></div>
  </>;
}
