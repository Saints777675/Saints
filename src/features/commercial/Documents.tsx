"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { Button, Field } from "@/components/ui/controls";
import { displayDate } from "@/features/crm/follow-ups";
import { commercialUrl, type CommercialCommand, type DocumentSnapshot } from "./contracts";
import { downloadCommercialPdf, resizeCommercialLogo, safeCommercialLogo } from "./document-pdf";
import { StudioServicePicker } from "@/features/workspace/StudioServicePicker";
import type { StudioService } from "@/features/workspace/catalog-contract";
import { dealAmountInput } from "./deal-money";

const documentKinds = {proposal:"Proposta comercial",quote:"Orçamento",report:"Relatório",contract:"Modelo de contrato",document:"Documento comercial"} as const;
type Kind = keyof typeof documentKinds;
type Content = DocumentSnapshot;
type TemplateContent = Pick<Content,"scope"|"items"|"terms">;
type Version = {version:number;snapshot:Partial<Content>;created_at:string};
type DocumentRow = {id:string;kind:Kind;title:string;current_version:number;approved_version:number|null;contact_id?:string|null;opportunity_id?:string|null;commercial_document_versions?:Version[]};
type ContactOption = {id:string;name:string};
type DealOption = {id:string;title:string;contact_id?:string|null};
type TemplateOption = TemplateContent & {id:string;name:string;kind:Kind};
export type DocumentCommand = Extract<CommercialCommand,{action:"save_document"|"approve_document"|"save_template"}>;

const starters: TemplateOption[] = [
  {id:"sites",name:"Desenvolvimento de sites",kind:"proposal",scope:"Planejamento, criação e publicação do site conforme o escopo acordado.",items:"Mapeamento de conteúdo\nDesign responsivo\nImplementação e entrega",terms:"Definir as páginas incluídas, o cronograma e as rodadas de revisão."},
  {id:"agencias",name:"Agência digital",kind:"proposal",scope:"Planejamento e execução de uma campanha alinhada aos objetivos do cliente.",items:"Diagnóstico\nPlano de campanha\nMateriais e acompanhamento",terms:"Definir canais, indicadores, entregas e aprovação de peças."},
  {id:"freelance",name:"Trabalho freelance",kind:"proposal",scope:"Entrega sob demanda com etapas de revisão combinadas com o cliente.",items:"Briefing\nExecução\nRevisão e entrega",terms:"Definir prazo, formato de entrega e condições para ajustes de escopo."},
  {id:"design",name:"Projeto de design",kind:"proposal",scope:"Criação de uma direção visual e das peças especificadas no briefing.",items:"Pesquisa e referências\nDireção visual\nArquivos finais",terms:"Definir formatos, quantidade de peças e rodadas de revisão."},
  {id:"consultoria",name:"Consultoria",kind:"proposal",scope:"Diagnóstico e apoio à implantação do plano acordado.",items:"Entrevista inicial\nDiagnóstico\nPlano de ação e devolutiva",terms:"Definir agenda, responsabilidades e materiais de entrada."},
  {id:"servicos",name:"Prestação de serviços",kind:"quote",scope:"Realização do serviço detalhado para o cliente.",items:"Preparação\nExecução\nEntrega ou visita de retorno",terms:"Definir materiais, data de início e condições de pagamento."},
];

const money = new Intl.NumberFormat("pt-BR", {style:"currency",currency:"BRL"});
const moneyLabel = (value: number) => money.format(value / 100);
const legalNotice = "Modelo sujeito a revisão jurídica antes de uso ou assinatura.";

function cents(value: FormDataEntryValue | null) {
  if (typeof value !== "string" || !/^[0-9]{1,7}(?:[.,][0-9]{1,2})?$/.test(value.trim())) return null;
  const [units, fraction = ""] = value.trim().split(/[.,]/);
  return Number(units) * 100 + Number(fraction.padEnd(2,"0"));
}

function docLink(path: string, organization: string, query: Record<string,string> = {}) {
  return `${path}?${new URLSearchParams({organization,...query})}`;
}

function DocumentPreview({content,kind,recipient,version}:{content:Partial<Content>;kind:Kind;recipient?:string;version?:number}) {
  return <article className="sa-card commercial-document-preview">
    <small>{documentKinds[kind]}{version ? ` · Versão ${version}` : " · Prévia"}</small>
    {/* eslint-disable-next-line @next/next/no-img-element -- Member-provided raster logo is limited to a validated data URL. */}
    {safeCommercialLogo(content.logo)&&<p><img alt="Logotipo da empresa" src={content.logo} width={84}/></p>}
    <h3>{content.title}</h3>
    {content.brand&&<p>{content.brand}</p>}
    {recipient&&<p>Para {recipient}</p>}
    {kind==="contract"&&<p>{legalNotice}</p>}
    <dl>
      {content.scope&&<><dt>Escopo</dt><dd className="sa-pre">{content.scope}</dd></>}
      {content.items&&<><dt>Itens</dt><dd className="sa-pre">{content.items}</dd></>}
      {typeof content.amount_cents==="number"&&(content.amount_cents>0||kind==="proposal"||kind==="quote")&&<>
        <dt>Valores</dt><dd>{moneyLabel(content.amount_cents)}</dd>
        {Boolean(content.discount_cents)&&<><dt>Desconto</dt><dd>{moneyLabel(content.discount_cents ?? 0)}</dd></>}
        <dt>Total</dt><dd>{moneyLabel(content.amount_cents-(content.discount_cents ?? 0))}</dd>
      </>}
      {content.expires_on&&<><dt>Validade</dt><dd>{displayDate(content.expires_on)}</dd></>}
      {content.terms&&<><dt>Condições</dt><dd className="sa-pre">{content.terms}</dd></>}
    </dl>
  </article>;
}

function DownloadButton({content,kind,recipient,version}:{content:Partial<Content>;kind:Kind;recipient?:string;version:number}) {
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  return <>
    <Button variant="secondary" disabled={busy} onClick={async()=>{
      setError("");setBusy(true);
      const title=content.title || "Documento comercial";
      try {
        await downloadCommercialPdf([
          {text:`${documentKinds[kind]} · Versão ${version}`,size:10},
          {text:title,size:20,gap:12},
          ...(content.brand ? [{text:content.brand}] : []),
          ...(recipient ? [{text:`Para ${recipient}`}] : []),
          ...(kind==="contract" ? [{text:legalNotice}] : []),
          ...(content.scope ? [{text:"Escopo",size:13},{text:content.scope}] : []),
          ...(content.items ? [{text:"Itens",size:13},{text:content.items}] : []),
          ...(typeof content.amount_cents==="number"&&(content.amount_cents>0||kind==="proposal"||kind==="quote") ? [{text:`Valor: ${moneyLabel(content.amount_cents)}`},{text:`Desconto: ${moneyLabel(content.discount_cents ?? 0)}`},{text:`Total: ${moneyLabel(content.amount_cents-(content.discount_cents ?? 0))}`}] : []),
          ...(content.expires_on ? [{text:`Validade: ${displayDate(content.expires_on)}`}] : []),
          ...(content.terms ? [{text:"Condições",size:13},{text:content.terms}] : []),
        ],`${title}-v${version}`,content.logo);
      } catch {
        setError("Não foi possível exportar o PDF. Confira o logotipo e tente novamente.");
      } finally { setBusy(false); }
    }}>{busy?"Preparando PDF…":"Baixar PDF"}</Button>
    {error&&<p role="alert">{error}</p>}
  </>;
}

type DocumentData = {
  rows: unknown[];
  contacts:ContactOption[];
  templates:TemplateOption[];
  deals?:DealOption[];
  offer?:Partial<DocumentSnapshot>|null;
  services?:StudioService[];
};

type Props = {
  organization:string;
  data:DocumentData;
  record?:string;
  dispatch:(payload:DocumentCommand)=>Promise<unknown>;
  refresh:()=>void;
  writable:boolean;
};

function resultId(result:unknown):string|undefined {
  if (typeof result==="string") return result;
  if (!result||typeof result!=="object") return;
  if ("id" in result&&typeof result.id==="string") return result.id;
  if ("data" in result) return resultId(result.data);
}

function DocumentEditor({data,document,version,defaultDeal,defaultContact,dispatch,onSaved}:{data:DocumentData;document?:DocumentRow;version?:Version;defaultDeal?:string;defaultContact?:string;dispatch:Props["dispatch"];onSaved:(id?:string)=>void}) {
  const itemsInput = useRef<HTMLTextAreaElement>(null);
  const totalInput = useRef<HTMLInputElement>(null);
  const [kind,setKind] = useState<Kind>(document?.kind ?? "proposal");
  const initialDeal = (data.deals ?? []).find(item=>item.id===defaultDeal);
  const [deal,setDeal] = useState(defaultDeal ?? "");
  const [contact,setContact] = useState(defaultContact ?? "");
  const [template,setTemplate] = useState<TemplateOption>();
  const [logo,setLogo] = useState(version?.snapshot.logo ?? data.offer?.logo ?? "");
  const [preview,setPreview] = useState<Content>();
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const [imageBusy,setImageBusy] = useState(false);
  const fileVersion=useRef(0);
  const request=useRef<string|null>(null);
  const previewRef=useRef<HTMLElement>(null);
  const chosenDeal=data.deals?.find(item=>item.id===deal);
  const linkedContact=document?.contact_id ?? (chosenDeal ? chosenDeal.contact_id : contact);
  const recipient=data.contacts.find(item=>item.id===linkedContact)?.name ?? version?.snapshot.client_name;
  const values=version?.snapshot ?? data.offer;
  const usableTemplate=template?.kind===kind?template:undefined;
  const missingLink=!document && (deal ? !chosenDeal : Boolean(contact && !data.contacts.some(item=>item.id===contact)));
  const templateKey=usableTemplate?.id ?? "sem-template";

  if (missingLink) return <p role="alert">O vínculo selecionado não está disponível neste espaço. Volte aos documentos para iniciar outro registro.</p>;

  return <div className="commercial-document-editor">
    {!document&&<>
      <label className="sa-form">Tipo de documento<select value={kind} onChange={event=>{setKind(event.target.value as Kind);setTemplate(undefined);setPreview(undefined);}}>
        {Object.entries(documentKinds).map(([key,label])=><option value={key} key={key}>{label}</option>)}
      </select></label>
      <label className="sa-form">Usar um template<select value={usableTemplate?.id ?? ""} onChange={event=>{
        setTemplate([...starters,...data.templates].find(item=>item.id===event.target.value));setPreview(undefined);
      }}><option value="">Documento em branco</option>{[...starters,...data.templates].filter(item=>item.kind===kind).map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    </>}
    <form className="sa-form" onChange={()=>{setPreview(undefined);setError("");}} onSubmit={event=>{
      event.preventDefault();
      const form=new FormData(event.currentTarget);
      const field=(key:string)=>String(form.get(key)??"").trim();
      const amount=cents(form.get("amount"));
      const discount=cents(form.get("discount"));
      if (amount===null||discount===null||discount>amount) {setError("Confira o valor e o desconto. O desconto deve ser menor ou igual ao valor.");return;}
      const title=field("title");
      if (!title) {setError("Preencha o título do documento.");return;}
      const scope=field("scope");
      const items=field("items");
      const terms=field("terms");
      if ((kind==="proposal"||kind==="quote")&&(!scope||!items||!terms)) {setError("Preencha o escopo, os itens e as condições.");return;}
      request.current=crypto.randomUUID();
      setPreview({title,scope,items,terms,brand:field("brand"),client_name:linkedContact ? (recipient??"") : field("client_name"),amount_cents:amount,discount_cents:discount,expires_on:field("expires")||null,logo});
      setError("");
      requestAnimationFrame(()=>previewRef.current?.focus());
    }}>
      {!document&&<>
        <label>Negociação<select value={deal} onChange={event=>setDeal(event.target.value)}><option value="">Sem negociação</option>{data.deals?.map(item=><option value={item.id} key={item.id}>{item.title}</option>)}</select></label>
        {deal ? <p>Contato vinculado · {recipient ?? "Nenhum contato nesta negociação"}</p> : <label>Contato<select value={contact} onChange={event=>setContact(event.target.value)}><option value="">Sem contato</option>{data.contacts.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}</select></label>}
      </>}
      {kind==="contract"&&<p>{legalNotice}</p>}
      {!document&&data.services&&(kind==="quote"||kind==="proposal")&&<StudioServicePicker services={data.services}
        label="Preencher itens e valor base" onApply={service=>{
          if (itemsInput.current) itemsInput.current.value=service.name;
          if (totalInput.current) totalInput.current.value=dealAmountInput(service.base_price_cents);
          setPreview(undefined);setError("");
        }}/>}
      <Field name="title" label="Título" help="" maxLength={120} required defaultValue={values?.title ?? (initialDeal ? `${documentKinds[kind]} · ${initialDeal.title}`.slice(0,120) : "")}/>
      <Field name="brand" label="Nome da empresa emissora" help="" maxLength={120} defaultValue={values?.brand}/>
      {!linkedContact&&<Field name="client_name" label="Nome do destinatário" help="Opcional. Use o contato do CRM para criar o vínculo." maxLength={120} defaultValue={values?.client_name}/>}
      <Field name="logo" label="Logotipo da empresa" help="PNG ou JPEG de até 300 KB e 2048 px por lado." type="file" accept="image/png,image/jpeg" onChange={async event=>{
        const file=event.target.files?.[0];
        const operation=++fileVersion.current;
        setPreview(undefined);setError("");
        if (!file) {setImageBusy(false);return;}
        setImageBusy(true);
        try {
          const resized=await resizeCommercialLogo(file);
          if (operation===fileVersion.current) setLogo(resized);
        } catch (failure) {
          if (operation===fileVersion.current) setError(failure instanceof Error ? failure.message : "Logotipo inválido.");
        } finally {if (operation===fileVersion.current) setImageBusy(false);}
      }}/>
      {logo&&<Button variant="secondary" onClick={()=>{fileVersion.current++;setImageBusy(false);setLogo("");setPreview(undefined);}}>Remover logotipo</Button>}
      <label key={templateKey+"-scope"}>Escopo<textarea name="scope" defaultValue={usableTemplate?.scope??values?.scope} required={kind==="proposal"||kind==="quote"} maxLength={1500}/></label>
      <label key={templateKey+"-items"}>Itens<textarea ref={itemsInput} name="items" defaultValue={usableTemplate?.items??values?.items} required={kind==="proposal"||kind==="quote"} maxLength={1500}/></label>
      <Field ref={totalInput} name="amount" label="Valor em reais" help="Ex.: 180,00." inputMode="decimal" maxLength={10} defaultValue={((values?.amount_cents??0)/100).toFixed(2).replace(".",",")}/>
      <Field name="discount" label="Desconto em reais" help="" inputMode="decimal" maxLength={10} defaultValue={((values?.discount_cents??0)/100).toFixed(2).replace(".",",")}/>
      <Field name="expires" label="Validade" help="" type="date" min="1900-01-01" max="9999-12-31" defaultValue={values?.expires_on ?? undefined} required={kind==="proposal"||kind==="quote"}/>
      <label key={templateKey+"-terms"}>Condições<textarea name="terms" defaultValue={usableTemplate?.terms??values?.terms} required={kind==="proposal"||kind==="quote"} maxLength={1000}/></label>
      <Button type="submit" disabled={imageBusy||busy}>{imageBusy?"Processando logotipo…":"Revisar documento"}</Button>
    </form>
    {preview&&<section ref={previewRef} tabIndex={-1} aria-label="Prévia do documento">
      <DocumentPreview content={preview} kind={kind} recipient={preview.client_name}/>
      <Button disabled={busy} onClick={async()=>{
        if (!request.current) return;
        setBusy(true);setError("");
        try {
          const result=await dispatch({action:"save_document",kind,content:preview,document:document?.id,deal:deal||undefined,contact:chosenDeal ? undefined : contact||undefined,expected:document?.current_version,request:request.current});
          onSaved(resultId(result));
        } catch (failure) {setError(failure instanceof Error ? failure.message : "Não foi possível salvar o documento.");}
        finally {setBusy(false);}
      }}>{busy?"Salvando…":document?"Salvar nova versão":"Salvar documento"}</Button>
    </section>}
    {error&&<p role="alert">{error}</p>}
  </div>;
}

function TemplateLibrary({templates,dispatch,refresh}:{templates:TemplateOption[];dispatch:Props["dispatch"];refresh:Props["refresh"]}) {
  const [chosen,setChosen]=useState<TemplateOption>();
  const [feedback,setFeedback]=useState("");
  const [busy,setBusy]=useState(false);
  return <details className="sa-card">
    <summary>Templates comerciais</summary>
    <p>Duplique um template e adapte escopo, itens e condições ao seu negócio.</p>
    <form className="sa-form" onSubmit={async event=>{
      event.preventDefault();const form=new FormData(event.currentTarget);
      const field=(name:string)=>String(form.get(name)??"").trim();
      setBusy(true);setFeedback("");
      try {
        await dispatch({action:"save_template",kind:field("kind") as Kind,title:field("title"),scope:field("scope"),items:field("items"),terms:field("terms")});
        setFeedback("Template salvo neste espaço.");refresh();
      } catch (failure) {setFeedback(failure instanceof Error ? failure.message : "Não foi possível salvar o template.");}
      finally {setBusy(false);}
    }}>
      <label>Template de origem<select value={chosen?.id??""} onChange={event=>setChosen([...starters,...templates].find(item=>item.id===event.target.value))}><option value="">Começar em branco</option>{[...starters,...templates].map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <fieldset key={chosen?.id??"new"} className="sa-form" disabled={busy}>
        <legend>Personalizar template</legend>
        <Field name="title" label="Nome do template" help="" defaultValue={chosen?`${chosen.name.slice(0,80)} (cópia)`:undefined} maxLength={90} required/>
        <label>Tipo de template<select name="kind" defaultValue={chosen?.kind??"proposal"}>{Object.entries(documentKinds).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
        <label>Escopo do template<textarea name="scope" defaultValue={chosen?.scope} maxLength={1500}/></label>
        <label>Itens do template<textarea name="items" defaultValue={chosen?.items} maxLength={1500}/></label>
        <label>Condições do template<textarea name="terms" defaultValue={chosen?.terms} maxLength={1000}/></label>
        <Button type="submit">{busy?"Salvando…":"Salvar template"}</Button>
      </fieldset>
      {feedback&&<p role="status">{feedback}</p>}
    </form>
  </details>;
}

function DocumentDetail({row,organization,data,dispatch,refresh,writable}:{row:DocumentRow}&Omit<Props,"record">) {
  const [selection,setSelection]=useState<number>();
  const [confirm,setConfirm]=useState(false);
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const versions=[...(row.commercial_document_versions??[])].sort((a,b)=>b.version-a.version);
  const current=versions.find(item=>item.version===row.current_version);
  const selected=versions.find(item=>item.version===selection)??current;
  const recipient=selected?.snapshot.client_name ?? data.contacts.find(item=>item.id===row.contact_id)?.name;
  const approved=row.approved_version===row.current_version;
  const canApprove=(row.kind==="proposal"||row.kind==="quote")&&Boolean(row.contact_id&&row.opportunity_id)&&!approved;

  return <div className="commercial-document-detail">
    <h2>{row.title}</h2>
    <p>{approved ? "Versão atual aprovada" : row.approved_version ? `Última aprovação · Versão ${row.approved_version}` : "Em revisão"}</p>
    {versions.length>0&&<label className="sa-form">Histórico de versões<select value={selected?.version??row.current_version} onChange={event=>{setSelection(Number(event.target.value));setConfirm(false);}}>
      {versions.map(version=><option key={version.version} value={version.version}>Versão {version.version} · {displayDate(version.created_at.slice(0,10))}</option>)}
    </select></label>}
    {selected ? <>
      <DocumentPreview content={selected.snapshot} kind={row.kind} recipient={recipient} version={selected.version}/>
      <div className="sa-actions"><DownloadButton key={selected.version} content={selected.snapshot} kind={row.kind} recipient={recipient} version={selected.version}/>
        {writable&&canApprove&&selected.version===row.current_version&&<Button variant="secondary" onClick={()=>setConfirm(value=>!value)} aria-expanded={confirm}>Registrar aprovação</Button>}
      </div>
    </> : <p>A versão está indisponível neste momento.</p>}
    {confirm&&<section className="sa-card" aria-label="Confirmar aprovação">
      <p>Confirme que o cliente aprovou a versão {row.current_version}. A Saints registrará a aprovação, marcará a negociação como ganha e habilitará o perfil do cliente.</p>
      <Button disabled={busy} onClick={async()=>{
        setBusy(true);setMessage("");
        try {
          const result=await dispatch({action:"approve_document",document:row.id,expected:row.current_version});
          const customer=resultId(result);
          setMessage(customer ? "Aprovação registrada. O cliente já está no CRM." : "Aprovação registrada.");
          setConfirm(false);refresh();
        } catch (failure) {setMessage(failure instanceof Error ? failure.message : "Não foi possível registrar a aprovação.");}
        finally {setBusy(false);}
      }}>{busy?"Registrando…":"Confirmar aprovação"}</Button>
    </section>}
    {message&&<p role="status">{message}</p>}
    {row.approved_version&&row.contact_id&&<Link className="button secondary" prefetch={false} href={commercialUrl(organization,"contacts",{id:row.contact_id})}>Abrir perfil do cliente</Link>}
    {writable&&current&&<details className="sa-card"><summary>Editar e criar versão</summary><DocumentEditor key={current.version} data={data} document={row} version={current} dispatch={dispatch} onSaved={()=>{setSelection(undefined);setMessage("Nova versão salva.");refresh();}}/></details>}
  </div>;
}

function isDocumentRow(value:unknown):value is DocumentRow {
  return Boolean(value&&typeof value==="object"&&"id" in value&&typeof value.id==="string"&&"kind" in value&&typeof value.kind==="string"&&Object.hasOwn(documentKinds,value.kind)&&"title" in value&&typeof value.title==="string");
}

export function Documents({organization,data,record,defaultDeal,defaultContact,dispatch,refresh,writable}:Props&{defaultDeal?:string;defaultContact?:string}) {
  const pathname=usePathname();
  const search=useSearchParams();
  const router=useRouter();
  const [created,setCreated]=useState("");
  const rows=data.rows.filter(isDocumentRow);
  const current=rows.find(row=>row.id===record);
  return <section aria-label="Documentos comerciais">
    {record&&<p><Link className="button secondary" href={docLink(pathname,organization)} prefetch={false}>Todos os documentos</Link></p>}
    {record ? current ? <DocumentDetail key={current.id} row={current} organization={organization} data={data} dispatch={dispatch} refresh={refresh} writable={writable}/> : <p>Documento indisponível neste espaço.</p> : <>
      {writable&&<details className="sa-card" open={(Boolean(defaultDeal||defaultContact)||search.get("novo")==="1")||undefined}>
        <summary>Novo documento</summary>
        <DocumentEditor key={created} data={data} defaultDeal={defaultDeal} defaultContact={defaultContact} dispatch={dispatch} onSaved={id=>{
          setCreated(id??crypto.randomUUID());
          if (id) router.push(docLink(pathname,organization,{id}));
          else refresh();
        }}/>
      </details>}
      {created&&<p role="status">Documento salvo neste espaço.</p>}
      {writable&&<TemplateLibrary templates={data.templates} dispatch={dispatch} refresh={refresh}/>}
      <h2>Documentos do espaço</h2>
      {rows.length ? <ul className="sa-list">{rows.map(row=><li key={row.id}>
        <Link className="button secondary sa-compact-action" prefetch={false} href={docLink(pathname,organization,{id:row.id})}>{row.title}</Link>
        <p>{documentKinds[row.kind]} · Versão {row.current_version}{row.approved_version===row.current_version ? " · Aprovada" : ""}</p>
      </li>)}</ul> : <p>Nenhum documento foi salvo neste espaço.</p>}
    </>}
  </section>;
}
