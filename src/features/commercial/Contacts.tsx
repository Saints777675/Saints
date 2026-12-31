"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/controls";
import { commercialUrl, type CommercialCommand } from "./contracts";
import type { CommercialData } from "./CommercialWorkspace";
import { ContactReviewControls } from "@/features/reviews/ContactReviewControls";
import { CustomerVehicles } from "./CustomerVehicles";

type Contact = {id:string;name:string;email:string;phone:string;company_id:string|null;customer_at:string|null;favorite:boolean;archived_at:string|null;notes:string};
type Props={organization:string;record?:string;data:CommercialData;dispatch:(command:CommercialCommand)=>Promise<unknown>;writable:boolean;canDeleteHistory?:boolean;studio:boolean;vehiclePage:number;onVehiclePage:(page:number)=>void};
const field=(form:FormData,name:string)=>String(form.get(name)??"").trim();

function Form({onSave,children,label}:{onSave:(values:FormData)=>Promise<void>;children:ReactNode;label:string}) {
  const [busy,setBusy]=useState(false);
  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();if(busy)return;
    setBusy(true);
    try {await onSave(new FormData(event.currentTarget));}
    catch { /* The workspace displays errors without discarding the form. */ }
    finally {setBusy(false);}
  }
  return <form className="sa-form" onSubmit={save}>{children}<Button type="submit" disabled={busy}>{busy?"Salvando…":label}</Button></form>;
}

export function Contacts({organization,record,data,dispatch,writable,canDeleteHistory=false,studio,vehiclePage,onVehiclePage}:Props) {
  const router=useRouter();
  const rows=data.rows as Contact[];
  const current=rows.find(item=>item.id===record);
  const [message,setMessage]=useState("");
  const [company,setCompany]=useState<string>();
  const currentCompany=data.companies.find(item=>item.id===company);
  function flag(kind:"favorite"|"archive",enabled:boolean) {
    if(current)void dispatch({action:"set_flag",id:current.id,resource:"contact",flag:kind,enabled}).then(()=>setMessage("Contato atualizado.")).catch(()=>undefined);
  }

  if(record) return current?<section className="sa-card" aria-label="Perfil do contato">
    <div className="commercial-detail-heading"><div><p>{current.customer_at?"Cliente":"Contato"}</p><h2>{current.name}</h2></div><Link prefetch={false} className="button secondary" href={commercialUrl(organization,"contacts")}>Voltar para clientes</Link></div>
    <dl className="commercial-data"><div><dt>E-mail</dt><dd>{current.email||"Não informado"}</dd></div><div><dt>{studio?"WhatsApp":"Telefone"}</dt><dd>{current.phone||"Não informado"}</dd></div>{!studio&&<div><dt>Empresa</dt><dd>{data.companies.find(item=>item.id===current.company_id)?.name||"Não informada"}</dd></div>}</dl>
    {current.notes&&<p className="commercial-note">{current.notes}</p>}
    {writable&&<>
      <div className="sa-actions"><Button variant="secondary" onClick={()=>flag("favorite",!current.favorite)}>{current.favorite?"Remover dos favoritos":"Favoritar contato"}</Button><Button variant="secondary" onClick={()=>flag("archive",!current.archived_at)}>{current.archived_at?"Restaurar contato":"Arquivar contato"}</Button></div>
      <details><summary>Editar dados do contato</summary><Form label="Salvar contato" onSave={async values=>{
        await dispatch({action:"update_contact",id:current.id,name:field(values,"name"),email:field(values,"email"),phone:field(values,"phone"),company_id:studio?current.company_id:field(values,"company")||null,notes:field(values,"notes")});setMessage("Contato atualizado.");
      }}>
        <label>Nome<input className="sa-input" name="name" defaultValue={current.name} maxLength={90} required/></label><label>E-mail<input className="sa-input" name="email" type="email" defaultValue={current.email} maxLength={254}/></label><label>{studio?"WhatsApp":"Telefone"}<input className="sa-input" name="phone" type="tel" defaultValue={current.phone} maxLength={40}/></label>
        {!studio&&<label>Empresa<select name="company" defaultValue={current.company_id??""}><option value="">Sem empresa</option>{data.companies.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
        <label>Observações<textarea name="notes" defaultValue={current.notes} maxLength={2000}/></label>
      </Form></details>
    </>}
    {studio && <CustomerVehicles vehicles={data.vehicles} page={vehiclePage} more={data.moreVehicles}
      onPage={onVehiclePage} writable={writable&&!current.archived_at}
      onLink={vehicle=>dispatch({action:"link_vehicle",contact:current.id,vehicle})}
      onUpdate={(id,vehicle)=>dispatch({action:"update_vehicle",id,vehicle})}/>}
    {!studio&&<ContactReviewControls organization={organization} contactId={current.id} writable={writable} canDeleteHistory={canDeleteHistory}/>}
    <p role="status">{message}</p>
  </section>:null;

  return <>
    {writable&&<details className="sa-card" open={rows.length===0||undefined}><summary>{studio?"Novo cliente":"Cadastrar contato ou cliente"}</summary>
      <p>Comece pelo nome. Você pode completar os dados depois.</p>
      <Form label={studio?"Salvar cliente":"Cadastrar contato"} onSave={async values=>{
        const response=await dispatch({action:"create_contact",contact:{name:field(values,"name"),email:field(values,"email"),phone:field(values,"phone"),company:field(values,"company"),customer:studio||values.has("customer")}});
        if(response&&typeof response==="object"&&"id" in response&&typeof response.id==="string")router.push(commercialUrl(organization,"contacts",{id:response.id}));
      }}>
        <label>{studio?"Nome do cliente":"Nome do contato"}<input className="sa-input" name="name" maxLength={90} required/></label><label>E-mail<input className="sa-input" name="email" type="email" maxLength={254}/></label><label>{studio?"WhatsApp":"Telefone"}<input className="sa-input" name="phone" type="tel" maxLength={40}/></label>
        {!studio&&<><label>Empresa<input className="sa-input" name="company" maxLength={120} list="commercial-company-options"/></label>
        <datalist id="commercial-company-options">{data.companies.map(item=><option key={item.id} value={item.name}/>)}</datalist></>}
        {!studio&&<label className="checkbox"><input name="customer" type="checkbox"/> Já é cliente</label>}
      </Form>
    </details>}
    <section className="sa-card"><h2>{studio?"Clientes":"Contatos do espaço"}</h2>{rows.length?<ul className={studio?"commercial-rows studio-contact-list":"commercial-rows"}>{rows.map(item=><li key={item.id}>
      <Link href={commercialUrl(organization,"contacts",{id:item.id})} prefetch={false}>{item.name}</Link>
      <span>{item.customer_at?"Cliente":"Contato"}{item.favorite?" · Favorito":""}{item.archived_at?" · Arquivado":""}</span>
      {studio && item.phone ? <p>{item.phone}</p> : item.email && <p>{item.email}</p>}
    </li>)}</ul>:<p>Nenhum contato corresponde a esta consulta.</p>}</section>
    {!studio&&<details className="sa-card"><summary>Empresas</summary>
      {data.companies.length>0&&<ul className="commercial-rows">{data.companies.map(item=><li key={item.id}><strong>{item.name}</strong>{item.website&&<span>{item.website}</span>}{writable&&<Button variant="secondary" onClick={()=>{setCompany(item.id);setMessage("");}}>Editar empresa</Button>}</li>)}</ul>}
      {writable&&<Form key={company??"new"} label={currentCompany?"Salvar empresa":"Cadastrar empresa"} onSave={async values=>{
        await dispatch({action:"save_company",id:company,name:field(values,"name"),website:field(values,"website")});setCompany(undefined);setMessage("Empresa salva no espaço.");
      }}>
        <label>Nome da empresa<input className="sa-input" name="name" defaultValue={currentCompany?.name} maxLength={120} required/></label><label>Site da empresa<input className="sa-input" name="website" defaultValue={currentCompany?.website} type="url" maxLength={300}/></label>
        {currentCompany&&<Button variant="secondary" onClick={()=>setCompany(undefined)}>Cancelar edição</Button>}
      </Form>}<p role="status">{message}</p>
    </details>}
  </>;
}
