"use client";

import Link from "next/link";
import { ProspectPreviewPanel } from "./ProspectPreviewPanel";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { Button, Field } from "@/components/ui/controls";
import { displayDate } from "@/features/crm/follow-ups";
import { initial as initialPipeline } from "@/features/crm/templates";
import {
  commercialCommand, commercialUrl, csvLead, leadScore, leadStates, presenceLabels, scoring,
  type CommercialCommand, type ScoreWeights,
} from "./contracts";
import { essentialStages } from "./essential-stages";
import { parseCommercialCsv, previewLeadCsv, type CommercialCsv, type CommercialCsvField, type LeadCsvMapping } from "./csv";

type LeadFields=Extract<CommercialCommand,{action:"save_lead"}>["lead"];
type Lead=LeadFields & {id:string;revision:number;archived_at:string|null;favorite:boolean};
type Dispatch=(command:CommercialCommand)=>Promise<unknown>;
type Props = {
  essential:boolean;
  organization:string;
  record?:string;
  writable:boolean;
  canSetWeights:boolean;
  dispatch:Dispatch;
  data:{
    rows:readonly unknown[];
    members:{id:string;label:string}[];
    pipelines:{id:string;name:string;configuration:{stages:string[]}}[];
    weights:ScoreWeights;
    relatedDeals?:{id:string;title:string}[];
  };
};

const scoreKeys=Object.keys(scoring) as (keyof ScoreWeights)[];
const csvFields = {name:"Nome",email:"E-mail",company:"Empresa",phone:"Telefone",source:"Origem",segment:"Segmento",location:"Localização",website:"Site",linkedin:"Rede social",tags:"Tags"} as const;
const csvKeys=Object.keys(csvFields) as CommercialCsvField[];
const csvAliases:Record<CommercialCsvField,string[]>={name:["nome","name","lead","contato"],email:["email","e_mail"],company:["empresa","company"],phone:["telefone","phone","celular"],source:["origem","source"],segment:["segmento","segment"],location:["localizacao","location","cidade"],website:["site","website"],linkedin:["linkedin","rede_social"],tags:["tags","etiquetas"]};
const slugHeader=(value:string)=>value.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g,"_").replace(/^_|_$/g,"");
const input=(form:FormData,name:string)=>String(form.get(name)??"").trim();

function idFrom(result:unknown):string|undefined {
  if (typeof result==="string") return result;
  if (result&&typeof result==="object") {
    if ("id" in result&&typeof result.id==="string") return result.id;
    if ("data" in result) return idFrom(result.data);
  }
}

function statusFrom(result:unknown):{inserted:number;skipped:number}|undefined {
  if (result&&typeof result==="object") {
    if ("inserted" in result&&"skipped" in result&&typeof result.inserted==="number"&&typeof result.skipped==="number") return {inserted:result.inserted,skipped:result.skipped};
    if ("data" in result) return statusFrom(result.data);
  }
}

function isLead(row:unknown):row is Lead {
  return Boolean(row&&typeof row==="object"&&"id" in row&&typeof row.id==="string"&&"name" in row&&typeof row.name==="string"&&"revision" in row&&typeof row.revision==="number"&&"status" in row&&typeof row.status==="string"&&Object.hasOwn(leadStates,row.status));
}

function useLeadAction(dispatch:Dispatch) {
  const [busy,setBusy]=useState(false);
  const [feedback,setFeedback]=useState("");
  const active=useRef(false);
  async function perform(task:(run:Dispatch)=>Promise<void>) {
    if (active.current) return;
    active.current=true;setBusy(true);setFeedback("");
    try {await task(dispatch);}
    catch (error) {setFeedback(error instanceof Error ? error.message : "Não foi possível concluir a operação.");}
    finally {active.current=false;setBusy(false);}
  }
  return {busy,feedback,setFeedback,perform};
}

function LeadForm({lead,members,dispatch,onSaved}:{lead?:Lead;members:Props["data"]["members"];dispatch:Dispatch;onSaved:(id?:string)=>void}) {
  const [presence,setPresence]=useState<LeadFields["presence"]>(lead?.presence??"inconclusive");
  const request=useRef<string|null>(null);
  const {busy,feedback,setFeedback,perform}=useLeadAction(dispatch);
  return <form className="sa-form" onInput={()=>{request.current=null;}} onInvalid={event=>{
    const details=event.target instanceof HTMLElement ? event.target.closest("details") : null;
    if (details) details.open=true;
  }} onSubmit={event=>{
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    request.current??=crypto.randomUUID();
    const candidate:CommercialCommand={action:"save_lead",id:lead?.id,revision:lead?.revision,request:request.current,lead:{
      name:input(form,"name"),email:input(form,"email"),company:input(form,"company"),phone:input(form,"phone"),
      status:input(form,"status") as LeadFields["status"],owner_id:input(form,"owner")||null,
      source:input(form,"source"),segment:input(form,"segment"),location:input(form,"location"),list_name:input(form,"list"),
      website:input(form,"website"),linkedin:input(form,"linkedin"),presence,evidence_source:input(form,"evidence"),consulted_on:input(form,"consulted")||null,
      tags:[...new Set(input(form,"tags").split(/[,|]/u).map(tag=>tag.trim()).filter(Boolean))],
      next_contact:input(form,"next_contact")||null,next_action:input(form,"next_action"),notes:input(form,"notes"),
      score_inputs:Object.fromEntries(scoreKeys.map(key=>[key,form.has(key)])) as LeadFields["score_inputs"],
    }};
    const checked=commercialCommand.safeParse(candidate);
    if (!checked.success) {
      const path=checked.error.issues[0]?.path.at(-1);
      setFeedback(path==="tags" ? "Use até 8 tags, cada uma com no máximo 32 caracteres." : presence!=="inconclusive" ? "Confira o site informado, a fonte e a data da consulta." : "Confira os campos, as datas e os links preenchidos.");
      return;
    }
    void perform(async run=>{
      const result=await run(checked.data);
      setFeedback(lead?"Lead atualizado.":"Lead cadastrado neste espaço.");
      onSaved(idFrom(result));
    });
  }}>
    <Field name="name" label="Nome do lead" help="Pessoa ou empresa que você quer acompanhar." maxLength={90} required defaultValue={lead?.name}/>
    <Field name="email" type="email" label="E-mail" help="" maxLength={254} defaultValue={lead?.email}/>
    <Field name="company" label="Empresa" help="" maxLength={120} defaultValue={lead?.company}/>
    <details>
      <summary>Dados complementares</summary>
      <div className="sa-form">
        <Field name="phone" type="tel" label="Telefone" help="" maxLength={40} defaultValue={lead?.phone}/>
        <label>Status<select name="status" defaultValue={lead?.status??"new"}>{Object.entries(leadStates).map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></label>
        <label>Responsável<select name="owner" defaultValue={lead?.owner_id??""}><option value="">Sem responsável</option>{members.map(member=><option key={member.id} value={member.id}>{member.label}</option>)}</select></label>
        <Field name="source" label="Origem" help="Ex.: indicação, evento ou site." maxLength={80} defaultValue={lead?.source}/>
        <Field name="list" label="Lista" help="Agrupe leads de uma mesma campanha ou prospecção." maxLength={80} defaultValue={lead?.list_name}/>
        <Field name="segment" label="Segmento" help="" maxLength={80} defaultValue={lead?.segment}/>
        <Field name="location" label="Localização" help="" maxLength={120} defaultValue={lead?.location}/>
        <Field name="tags" label="Tags" help="Separe as tags por vírgulas." maxLength={263} defaultValue={lead?.tags?.join(", ")}/>
        <Field name="next_contact" type="date" label="Data do próximo contato" help="" min="1900-01-01" max="9999-12-31" defaultValue={lead?.next_contact??undefined}/>
        <Field name="next_action" label="Próxima ação" help="" maxLength={140} defaultValue={lead?.next_action}/>
        <label>Anotações<textarea name="notes" maxLength={2000} defaultValue={lead?.notes}/></label>
      </div>
    </details>
    <details>
      <summary>Presença digital e fonte consultada</summary>
      <div className="sa-form">
        <p>Registre manualmente o resultado da consulta. Uma fonte sem endereço informado deixa a presença digital inconclusiva fora daquela fonte.</p>
        <label>Resultado da consulta<select name="presence" value={presence} onChange={event=>setPresence(event.target.value as LeadFields["presence"])}>{Object.entries(presenceLabels).map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></label>
        <Field name="website" type="url" label="Site informado" help="Endereço completo com http:// ou https://." maxLength={300} required={presence==="found"} disabled={presence==="not_found_at_source"} defaultValue={lead?.website}/>
        <Field name="linkedin" type="url" label="Link da rede social" help="" maxLength={300} defaultValue={lead?.linkedin}/>
        <Field name="evidence" label="Fonte consultada" help="Ex.: perfil comercial informado pela empresa." maxLength={180} required={presence!=="inconclusive"} defaultValue={lead?.evidence_source}/>
        <Field name="consulted" type="date" label="Data da consulta" help="" min="1900-01-01" max="9999-12-31" required={presence!=="inconclusive"} defaultValue={lead?.consulted_on??undefined}/>
      </div>
    </details>
    <details>
      <summary>Critérios de pontuação</summary>
      <fieldset className="sa-form">
        <legend>Sinais observados</legend>
        {scoreKeys.map(key=><label className="checkbox" key={key}><input type="checkbox" name={key} defaultChecked={lead?.score_inputs?.[key]}/>{scoring[key]}</label>)}
      </fieldset>
    </details>
    <Button type="submit" disabled={busy}>{busy?"Salvando…":lead?"Salvar alterações":"Salvar lead"}</Button>
    {feedback&&<p role="status">{feedback}</p>}
  </form>;
}

function LeadConversion({lead,pipelines,dispatch,onConverted,essential}:{lead:Lead;essential:boolean;pipelines:Props["data"]["pipelines"];dispatch:Dispatch;onConverted:(id:string)=>void}) {
  const [funnel,setFunnel]=useState(pipelines[0]?.id??"");
  const {busy,feedback,perform}=useLeadAction(dispatch);
  const selected=pipelines.find(item=>item.id===funnel)??pipelines[0];
  return <details className="sa-card"><summary>Criar negociação a partir do lead</summary>
    <form className="sa-form" onSubmit={event=>{
      event.preventDefault();
      const stage=input(new FormData(event.currentTarget),"stage");
      void perform(async run=>{
        const fallback={...initialPipeline,name:"Funil comercial",stages:essential?[...essentialStages]:["Novo lead","Qualificação","Primeiro contato","Negociação","Proposta enviada","Fechado","Perdido"]};
        const pipelineId=selected?.id ?? idFrom(await run({action:"save_pipeline",configuration:fallback}));
        if (!pipelineId) throw new Error("Não foi possível abrir o funil comercial.");
        const id=idFrom(await run({action:"convert_lead",id:lead.id,funnel:pipelineId,stage:stage||selected?.configuration.stages[0]||fallback.stages[0]}));
        if (id) onConverted(id);
      });
    }}>
      {selected&&!essential ? <>
        <label>Funil<select value={selected.id} onChange={event=>setFunnel(event.target.value)}>{pipelines.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
        <label>Etapa inicial<select key={selected.id} name="stage" required>{selected.configuration.stages.map(stage=><option key={stage}>{stage}</option>)}</select></label>
      </> : <p>{essential?"A negociação entra no seu funil para você acompanhar o próximo passo.":"A negociação começará na etapa Novo lead do funil comercial padrão."}</p>}
      <Button type="submit" disabled={busy}>{busy?"Criando negociação…":"Confirmar conversão"}</Button>
      {feedback&&<p role="status">{feedback}</p>}
    </form>
  </details>;
}

function ImportLeads({leads,dispatch}:{leads:Lead[];dispatch:Dispatch}) {
  const [csv,setCsv]=useState<CommercialCsv>();
  const [mapping,setMapping]=useState<LeadCsvMapping>({});
  const [confirmed,setConfirmed]=useState(false);
  const upload=useRef(0);
  const {busy,feedback,setFeedback,perform}=useLeadAction(dispatch);
  const draft=csv&&previewLeadCsv(csv,mapping,leads.map(lead=>lead.email));
  const rows:NonNullable<typeof draft>["rows"]=[];
  const errors=[...(draft?.errors??[])];
  const nameKey=({name,company}:{name:string;company:string})=>JSON.stringify([name.trim().toLowerCase(),company.trim().toLowerCase()]);
  const withoutEmail=new Set(leads.filter(lead=>!lead.email).map(nameKey));
  for (const row of draft?.rows??[]) {
    if (!csvLead.safeParse(row.lead).success) errors.push({line:row.line,message:"Confira os limites dos campos e das tags."});
    else if (!row.lead.email&&withoutEmail.has(nameKey(row.lead))) errors.push({line:row.line,message:"Já existe um lead sem e-mail com este nome e empresa."});
    else {
      if (!row.lead.email) withoutEmail.add(nameKey(row.lead));
      rows.push(row);
    }
  }
  const duplicateHelp="A Saints ignora duplicatas de outros resultados do espaço ao gravar.";
  return <details className="sa-card"><summary>Importar leads por CSV</summary>
    <div className="sa-form">
      <Field type="file" label="Arquivo CSV" help="Use CSV UTF-8, até 100 linhas e 128 KiB." accept=".csv,text/csv" disabled={busy} onChange={async event=>{
        const file=event.target.files?.[0];
        const current=++upload.current;
        setCsv(undefined);setConfirmed(false);setFeedback("");
        if (!file) return;
        if (file.size>128*1024) {setFeedback("O CSV deve ter até 128 KiB.");return;}
        try {
          const text=new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());
          if (upload.current!==current) return;
          const parsed=parseCommercialCsv(text);
          if (!parsed.ok) {setFeedback(parsed.error);return;}
          if (parsed.value.rows.length>100) {setFeedback("Importe até 100 leads por arquivo.");return;}
          const guessed:LeadCsvMapping={};
          for (const key of csvKeys) {
            const index=parsed.value.headers.findIndex(header=>csvAliases[key].includes(slugHeader(header)));
            if (index>=0) guessed[key]=index;
          }
          setMapping(guessed);setCsv(parsed.value);
        } catch {if (upload.current===current) setFeedback("Não foi possível ler o arquivo. Salve o CSV em UTF-8.");}
      }}/>
      {csv&&<>
        <fieldset className="sa-form" disabled={busy}>
          <legend>Mapeamento de colunas</legend>
          {csvKeys.map(key=><label key={key}>{csvFields[key]}<select value={mapping[key]??""} onChange={event=>{
            const value=event.target.value;
            setMapping(current=>{const next={...current};if (value==="") delete next[key];else next[key]=Number(value);return next;});
            setConfirmed(false);
          }}><option value="">{key==="name"?"Selecione uma coluna":"Ignorar"}</option>{csv.headers.map((header,index)=><option key={index} value={index}>{index+1}. {header||"Coluna sem nome"}</option>)}</select></label>)}
        </fieldset>
        <p role="status">{rows.length} {rows.length===1?"linha pronta":"linhas prontas"} para importar. {errors.length} {errors.length===1?"linha para revisar":"linhas para revisar"}.</p>
        {rows.length>0&&<ul className="sa-list" aria-label="Amostra da importação">{rows.slice(0,5).map(({line,lead})=><li key={line}>{lead.name}{lead.company?` · ${lead.company}`:""}{lead.email?` · ${lead.email}`:""}</li>)}</ul>}
        {errors.length>0&&<details><summary>Ver detalhes das linhas a revisar</summary><ul className="sa-list">{errors.map(error=><li key={error.line}>Linha {error.line} · {error.message}</li>)}</ul></details>}
        <p>{duplicateHelp} Os dados já cadastrados serão preservados.</p>
        <label className="checkbox"><input type="checkbox" checked={confirmed} disabled={!rows.length||busy} onChange={event=>setConfirmed(event.target.checked)}/>Revisei as colunas e quero importar as linhas válidas.</label>
        <Button disabled={!rows.length||!confirmed||busy} onClick={()=>void perform(async run=>{
          const result=statusFrom(await run({action:"import_leads",rows:rows.map(row=>row.lead),confirm:true}));
          setCsv(undefined);setConfirmed(false);
          setFeedback(result ? `${result.inserted} ${result.inserted===1?"lead importado":"leads importados"}. ${result.skipped} ${result.skipped===1?"registro existente preservado":"registros existentes preservados"}.` : "Importação concluída.");
        })}>{busy?"Importando…":"Importar leads válidos"}</Button>
      </>}
      {feedback&&<p role="status">{feedback}</p>}
    </div>
  </details>;
}

function LeadWeights({weights,dispatch}:{weights:ScoreWeights;dispatch:Dispatch}) {
  const {busy,feedback,setFeedback,perform}=useLeadAction(dispatch);
  return <details className="sa-card"><summary>Personalizar pesos da pontuação</summary>
    <form className="sa-form" onSubmit={event=>{
      event.preventDefault();const form=new FormData(event.currentTarget);
      const next=Object.fromEntries(scoreKeys.map(key=>[key,Number(form.get(key))])) as ScoreWeights;
      if (!Object.values(next).some(Boolean)) {setFeedback("Informe pelo menos um peso maior que zero.");return;}
      void perform(async run=>{await run({action:"save_weights",weights:next});setFeedback("Pesos atualizados neste espaço.");});
    }}>
      <p>A pontuação resume os sinais registrados. Ela serve para priorizar contatos e pode mudar após uma revisão.</p>
      {scoreKeys.map(key=><Field key={key} type="number" name={key} min="0" max="100" step="1" required label={scoring[key]} help="" defaultValue={weights[key]}/>)}
      <Button type="submit" disabled={busy}>Salvar pesos</Button>{feedback&&<p role="status">{feedback}</p>}
    </form>
  </details>;
}

function LeadDetail({lead,organization,data,writable,dispatch,essential}:{lead:Lead}&Pick<Props,"organization"|"data"|"writable"|"dispatch"|"essential">) {
  const router=useRouter();
  const {busy,feedback,perform}=useLeadAction(dispatch);
  const score=leadScore(lead.score_inputs??{},data.weights);
  const related=data.relatedDeals??[];
  const owner=data.members.find(member=>member.id===lead.owner_id)?.label;
  return <>
    <div className="sa-card">
      <h2>{lead.name}</h2>
      <p>{leadStates[lead.status]}{lead.company?` · ${lead.company}`:""}{lead.archived_at?" · Arquivado":""}</p>
      <dl>
        {lead.email&&<><dt>E-mail</dt><dd>{lead.email}</dd></>}
        {lead.phone&&<><dt>Telefone</dt><dd>{lead.phone}</dd></>}
        {owner&&<><dt>Responsável</dt><dd>{owner}</dd></>}
        {lead.list_name&&<><dt>Lista</dt><dd>{lead.list_name}</dd></>}
        {lead.location&&<><dt>Localização</dt><dd>{lead.location}</dd></>}
        {lead.segment&&<><dt>Segmento</dt><dd>{lead.segment}</dd></>}
        {lead.tags?.length>0&&<><dt>Tags</dt><dd>{lead.tags.join(", ")}</dd></>}
        <dt>Presença digital</dt><dd>{presenceLabels[lead.presence]}{lead.evidence_source?` · ${lead.evidence_source}`:""}{lead.consulted_on?` · ${displayDate(lead.consulted_on)}`:""}</dd>
        {lead.website&&<><dt>Site informado</dt><dd>{lead.website}</dd></>}
        {lead.linkedin&&<><dt>Rede social</dt><dd>{lead.linkedin}</dd></>}
        {lead.next_action&&<><dt>Próxima ação</dt><dd>{lead.next_action}</dd></>}
        {lead.next_contact&&<><dt>Próximo contato</dt><dd>{displayDate(lead.next_contact)}</dd></>}
        <dt>Pontuação comercial</dt><dd>{score.percent} de 100 · {score.reasons.length?score.reasons.join(", "):"Nenhum sinal pontuado"}</dd>
        {lead.notes&&<><dt>Anotações</dt><dd className="sa-pre">{lead.notes}</dd></>}
      </dl>
      {writable&&<div className="sa-actions">{(["favorite","archive"] as const).map(flag=>{
        const enabled=flag==="favorite"?lead.favorite:Boolean(lead.archived_at);
        const label=flag==="favorite" ? (enabled?"Remover dos favoritos":"Favoritar lead") : (enabled?"Restaurar lead":"Arquivar lead");
        return <Button key={flag} variant="secondary" disabled={busy} onClick={()=>void perform(async run=>{await run({action:"set_flag",id:lead.id,revision:lead.revision,resource:"lead",flag,enabled:!enabled});})}>{label}</Button>;
      })}</div>}
      {feedback&&<p role="status">{feedback}</p>}
    </div>
    <ProspectPreviewPanel key={`${organization}:${lead.id}`} organization={organization} lead={lead.id} writable={writable}
      archived={Boolean(lead.archived_at)} evidenceSource={lead.evidence_source} evidenceDate={lead.consulted_on}/>
    {writable&&<details className="sa-card"><summary>Editar lead</summary><LeadForm key={lead.revision} lead={lead} members={data.members} dispatch={dispatch} onSaved={()=>{}}/></details>}
    {writable&&!related.length&&!lead.archived_at&&lead.status!=="disqualified"&&<LeadConversion lead={lead} essential={essential} pipelines={data.pipelines} dispatch={dispatch} onConverted={id=>router.push(commercialUrl(organization,"opportunities",{id}))}/>}
  </>;
}

export function Leads({organization,data,record,writable,canSetWeights,dispatch,essential}:Props) {
  const router=useRouter();
  const search=useSearchParams();
  const rows=data.rows.filter(isLead);
  if (record) {
    const lead=rows.find(row=>row.id===record);
    return <section aria-label="Perfil do lead">
      <p><Link className="button secondary" prefetch={false} href={commercialUrl(organization,"leads")}>Todos os leads</Link></p>
      {lead?<LeadDetail key={lead.id} lead={lead} essential={essential} organization={organization} data={data} writable={writable} dispatch={dispatch}/>:<p>Lead indisponível neste espaço.</p>}
    </section>;
  }
  return <section aria-label="Leads comerciais">
    {writable&&<details className="sa-card" open={search.get("novo")==="1"||!rows.length||undefined}>
      <summary>Novo lead</summary>
      <LeadForm members={data.members} dispatch={dispatch} onSaved={id=>{if (id) router.push(commercialUrl(organization,"leads",{id}));}}/>
    </details>}
    {!essential&&writable&&<ImportLeads leads={rows} dispatch={dispatch}/>}
    {!essential&&writable&&canSetWeights&&<LeadWeights weights={data.weights} dispatch={dispatch}/>}
    <h2>Leads do espaço</h2>
    {rows.length ? <ul className="sa-list">{rows.map(lead=><li key={lead.id}>
      <Link className="button secondary sa-compact-action" href={commercialUrl(organization,"leads",{id:lead.id})} prefetch={false}>{lead.name}</Link>
      <p>{leadStates[lead.status]}{lead.company?` · ${lead.company}`:""} · {leadScore(lead.score_inputs??{},data.weights).percent} de 100{lead.favorite?" · Favorito":""}</p>
    </li>)}</ul>:<p>Nenhum lead nesta visualização. Cadastre um lead ou ajuste os filtros.</p>}
  </section>;
}
