"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button, Field } from "@/components/ui/controls";
import {
  resolveServicePriceCents,
  vehicleSizeLabels,
  vehicleSizes,
  type StudioService,
  type VehicleSize,
} from "@/features/workspace/catalog-contract";
import type { VehicleAsset } from "./customer-assets";
import { dealAmountInput, formatDealAmount, maximumDealCents, parseDealAmount } from "./deal-money";
import { saveStudioQuote, studioQuoteUrl, type StudioQuoteRow } from "./studio-quote-contract";

type Customer = {id:string;name:string;phone:string};
type DraftLine = {
  key:number;
  service:string;
  description:string;
  quantity:string;
  price:string;
  autoPrice:string|null;
  autoDescription:string|null;
};
const emptyLine = (key:number):DraftLine => ({
  key,service:"",description:"",quantity:"1",price:"",autoPrice:null,autoDescription:null,
});

export function StudioQuoteEditor({organization,services,record}:{organization:string;services:StudioService[];record?:StudioQuoteRow}) {
  const router=useRouter();
  const path=`/api/v1/organizations/${organization}/commercial`;
  const request=useRef("");
  const nextRow=useRef(record?.quote_details.lines.length??1);
  const [vehicleSize,setVehicleSize]=useState<""|VehicleSize>("");
  const [lines,setLines]=useState<DraftLine[]>(()=>record?.quote_details.lines.map((line,key)=>({
    key,service:line.service,description:line.description,quantity:String(line.quantity),price:dealAmountInput(line.unit_cents),
    autoPrice:null,autoDescription:null,
  }))??[emptyLine(0)]);
  const [customers,setCustomers]=useState<Customer[]>([]);
  const [term,setTerm]=useState("");
  const [search,setSearch]=useState<{term:string;page:number;more:boolean}>();
  const [customer,setCustomer]=useState<Customer>();
  const [asset,setAsset]=useState("");
  const [vehicles,setVehicles]=useState<VehicleAsset[]>([]);
  const [vehiclePage,setVehiclePage]=useState(1);
  const [moreVehicles,setMoreVehicles]=useState(false);
  const [pending,setPending]=useState(false);
  const [error,setError]=useState("");
  const alert=useRef<HTMLParagraphElement>(null);
  const vehicleField=useRef<HTMLSelectElement>(null);
  const total = lines.reduce((sum,line)=>sum+(parseDealAmount(line.price)??0)*(Number(line.quantity)||0),0);

  function fail(message:string) {setError(message);requestAnimationFrame(()=>alert.current?.focus());}
  async function send<T>(method:string,body:unknown):Promise<T> {
    const response=await fetch(path,{method,headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
    const payload=await response.json();
    if(!response.ok) throw new Error(payload.error?.code==="not_found"
      ?"Confira se o cliente, o veículo e os serviços estão disponíveis neste estúdio."
      :payload.error?.message??"Não foi possível concluir a solicitação.");
    return payload.data;
  }

  async function findCustomers(value:string,page:number) {
    setPending(true);setError("");
    setCustomer(undefined);setAsset("");setVehicles([]);
    try {
      const result=await send<{rows:Customer[];more:boolean}>("PUT",{view:"contacts",q:value,page});
      setCustomers(result.rows);setSearch({term:value,page,more:result.more});
    } catch(failure) {fail(failure instanceof Error?failure.message:"Não foi possível buscar clientes.");}
    finally {setPending(false);}
  }

  async function loadVehicles(person:Customer|undefined,page=1) {
    setCustomer(person);setPending(Boolean(person));setError("");
    if (page===1) {setVehicles([]);setAsset("");setMoreVehicles(false);}
    if (!person) return;
    try {
      const result=await send<{vehicles:VehicleAsset[];moreVehicles:boolean}>("PUT",{view:"contacts",id:person.id,page});
      setVehicles(previous=>page===1?result.vehicles:[...previous,...result.vehicles]);
      setVehiclePage(page);setMoreVehicles(result.moreVehicles);
      if (page===1 && result.vehicles.length===1 && !result.moreVehicles) setAsset(result.vehicles[0].id);
      requestAnimationFrame(()=>vehicleField.current?.focus());
    } catch(failure) {fail(failure instanceof Error?failure.message:"Não foi possível consultar os veículos.");}
    finally {setPending(false);}
  }

  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(pending) return;
    const form=new FormData(event.currentTarget);
    request.current ||= crypto.randomUUID();
    const parsed=saveStudioQuote.safeParse({action:"save_studio_quote",document:record?.id,expected:record?.current_version,
      request:request.current,contact:record?.contact_id??customer?.id,asset:record?.quote_asset_id??asset,
      title:form.get("title"),expires_on:form.get("validity"),lines:lines.map(line=>({service:line.service,
        description:line.description,quantity:Number(line.quantity),unit_cents:parseDealAmount(line.price)})),
    });
    if (!parsed.success||total>maximumDealCents) {
      fail("Confira o cliente, o veículo, a validade e os valores dos itens. Informe o valor em reais com até duas casas decimais.");
      return;
    }
    setPending(true);setError("");
    try {
      const {id}=await send<{id:string}>("POST",parsed.data);
      router.push(studioQuoteUrl(organization,{id}));
      router.refresh();
    } catch(failure) {fail(failure instanceof Error?failure.message:"Não foi possível salvar o orçamento.");}
    finally {setPending(false);}
  }

  function updateLine(key:number,values:Partial<DraftLine>) {
    setLines(previous=>previous.map(line=>line.key===key?{...line,...values}:line));
  }

  function handleVehicleSizeChange(nextValue: string) {
    const nextSize = (vehicleSizes.includes(nextValue as VehicleSize) ? nextValue : "") as "" | VehicleSize;
    setVehicleSize(nextSize);
    setLines(previous => previous.map(line => {
      if (!line.service) return line;
      const match = services.find(service => service.id === line.service);
      if (!match) return line;
      const untouchedPrice = line.price.trim() === "" || (line.autoPrice !== null && line.price === line.autoPrice);
      if (!untouchedPrice) return line;
      const nextPrice = dealAmountInput(resolveServicePriceCents(match, nextSize || null));
      return { ...line, price: nextPrice, autoPrice: nextPrice };
    }));
  }

  function handleServiceChange(line: DraftLine, nextServiceId: string) {
    const match = services.find(service => service.id === nextServiceId);
    if (!match) {
      const canResetDescription = line.autoDescription !== null && line.description === line.autoDescription;
      updateLine(line.key, {
        service: nextServiceId,
        price: "",
        autoPrice: null,
        ...(canResetDescription ? { description: "", autoDescription: null } : {}),
      });
      return;
    }
    const nextPrice = dealAmountInput(resolveServicePriceCents(match, vehicleSize || null));
    const packageDesc = match.is_package ? match.package_items.trim() : "";
    const canFillDescription = !line.description.trim() || (line.autoDescription !== null && line.description === line.autoDescription);
    updateLine(line.key, {
      service: nextServiceId,
      price: nextPrice,
      autoPrice: nextPrice,
      ...(canFillDescription
        ? { description: packageDesc, autoDescription: packageDesc || null }
        : { autoDescription: null }),
    });
  }

  return <section className="quote-sheet" aria-label={record?"Editar rascunho":"Novo orçamento"}>
    {record?<p className="quote-secondary">{record.client_name} · {record.quote_details.vehicle.brand} {record.quote_details.vehicle.model} · {record.quote_details.vehicle.plate}</p>:
      <form className="sa-form quote-customer-search" onSubmit={event=>{event.preventDefault();void findCustomers(term.trim(),1);}}>
        <Field name="customerSearch" value={term} onChange={event=>setTerm(event.target.value)} label="Buscar cliente" help="Use nome, WhatsApp ou placa." maxLength={80}/>
        <Button type="submit" variant="secondary" disabled={pending}>Buscar</Button>
      </form>}
    <form className="sa-form quote-editor" onSubmit={event=>void save(event)}>
      {!record&&<>
        <label>Cliente<select required value={customer?.id??""} disabled={pending||!customers.length} onChange={event=>{
          void loadVehicles(customers.find(person=>person.id===event.target.value));
        }}><option value="">Selecione o cliente</option>{customers.map(person=><option key={person.id} value={person.id}>{person.name}{person.phone?` · ${person.phone}`:""}</option>)}</select></label>
        {search&&!customers.length&&<p role="status">Nenhum cliente encontrado. Cadastre-o em Clientes e veículos.</p>}
        {search&&(search.more||search.page>1)&&<div className="sa-actions">
          <Button variant="secondary" disabled={pending||search.page===1} onClick={()=>void findCustomers(search.term,search.page-1)}>Clientes anteriores</Button>
          <Button variant="secondary" disabled={pending||!search.more} onClick={()=>void findCustomers(search.term,search.page+1)}>Mais clientes</Button>
        </div>}
        <label>Veículo<select ref={vehicleField} required value={asset} disabled={pending||!vehicles.length} onChange={event=>setAsset(event.target.value)}>
          <option value="">Selecione o veículo</option>{vehicles.map(vehicle=><option key={vehicle.id} value={vehicle.id}>{vehicle.brand} {vehicle.model} · {vehicle.identifier}</option>)}</select></label>
        {customer&&!pending&&!vehicles.length&&<p role="status">Vincule um veículo a este cliente antes de criar o orçamento.</p>}
        {customer&&moreVehicles&&<Button variant="secondary" disabled={pending} onClick={()=>void loadVehicles(customer,vehiclePage+1)}>Carregar mais veículos</Button>}
      </>}
      <div className="quote-fields">
        <Field name="title" label="Título do orçamento" help="Visível no workspace." maxLength={120} defaultValue={record?.title} required/>
        <Field name="validity" type="date" label="Validade" help="Último dia para o cliente decidir." max="9999-12-30" defaultValue={record?.expires_on} required/>
      </div>
      <label>Porte do veículo (opcional)
        <select value={vehicleSize} onChange={event => handleVehicleSizeChange(event.target.value)}>
          <option value="">Preço base padrão</option>
          {vehicleSizes.map(size => <option key={size} value={size}>{vehicleSizeLabels[size]}</option>)}
        </select>
      </label>
      <h2>Itens do orçamento</h2>
      {!services.length&&<p role="status">Cadastre um serviço ativo em Configurações para adicionar itens.</p>}
      {lines.map((line,index)=>{
        const selectedService=services.find(service=>service.id===line.service);
        return <fieldset key={line.key} className="quote-line-fields">
        <legend>Item {index+1}</legend>
        <label>Serviço<select value={line.service} required onChange={event=>handleServiceChange(line,event.target.value)}>
          <option value="">Selecione um serviço ativo</option>{line.service&&!services.some(service=>service.id===line.service)&&
            <option disabled value={line.service}>Serviço desativado. Selecione outro.</option>}
          {services.map(service=><option key={service.id} value={service.id}>{service.name}</option>)}</select></label>
        {selectedService?.is_package&&<small className="quote-secondary">Pacote / Combo do catálogo selecionado.</small>}
        <label>Descrição<textarea value={line.description} maxLength={400} rows={2} onChange={event=>updateLine(line.key,{description:event.target.value})}/></label>
        <div className="quote-fields">
          <Field label="Quantidade" help="" type="number" min={1} max={999} required value={line.quantity} onChange={event=>updateLine(line.key,{quantity:event.target.value})}/>
          <Field label="Valor unitário em reais" help="Ex.: 250,00." inputMode="decimal" maxLength={13} required value={line.price} onChange={event=>updateLine(line.key,{price:event.target.value})}/>
        </div>
        {lines.length>1&&<Button variant="secondary" aria-label={`Remover item ${index+1}`} onClick={()=>setLines(lines.filter(row=>row.key!==line.key))}>Remover item</Button>}
      </fieldset>;
      })}
      <Button variant="secondary" disabled={lines.length>=20||!services.length} onClick={()=>setLines([...lines,emptyLine(nextRow.current++)])}>Adicionar item</Button>
      <p className="quote-preview-total">Total estimado <strong>{formatDealAmount(total)}</strong></p>
      {error&&<p ref={alert} tabIndex={-1} role="alert" className="quote-error">{error}</p>}
      <Button type="submit" disabled={pending||!services.length}>{pending?"Aguarde…":"Salvar rascunho"}</Button>
    </form>
  </section>;
}
