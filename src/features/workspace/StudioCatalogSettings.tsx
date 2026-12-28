"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Boxes, Clock3, Plus } from "lucide-react";
import { Button, Checkbox, Field } from "@/components/ui/controls";
import type { WorkspaceResourceLabels } from "@/config/segments";
import { dealAmountInput, formatDealAmount, parseDealAmount } from "@/features/commercial/deal-money";
import {
  serviceDuration,
  studioBoxInput,
  studioServiceInput,
  vehicleSizeLabels,
  vehicleSizes,
  type StudioBox,
  type StudioCatalog,
  type StudioService,
  type VehicleSize,
} from "./catalog-contract";

type Kind = "services"|"boxes";
type Editor = {kind:"services";row?:StudioService}|{kind:"boxes";row?:StudioBox};

const sizeFields: ReadonlyArray<{ key: VehicleSize; name: string; label: string }> = [
  { key: "hatch", name: "price_hatch", label: "Preço Hatch (opcional)" },
  { key: "sedan", name: "price_sedan", label: "Preço Sedan (opcional)" },
  { key: "suv", name: "price_suv", label: "Preço SUV (opcional)" },
  { key: "picape", name: "price_picape", label: "Preço Picape (opcional)" },
];

function sizePriceSummary(row: StudioService) {
  const parts = vehicleSizes
    .filter(size => row[`price_${size}_cents`] !== null)
    .map(size => `${vehicleSizeLabels[size]} ${formatDealAmount(row[`price_${size}_cents`]!)}`);
  return parts.join(" · ");
}

export function StudioCatalogSettings({organization,initial,resource}:{organization:string;initial:StudioCatalog|null;resource:WorkspaceResourceLabels}) {
  const [catalog,setCatalog] = useState(initial);
  const [pages,setPages] = useState({services:1,boxes:1});
  const [editor,setEditor] = useState<Editor>();
  const [busy,setBusy] = useState(false);
  const [status,setStatus] = useState("");
  const [error,setError] = useState("");
  const firstField = useRef<HTMLInputElement>(null);
  const origin = useRef<HTMLElement>(null);
  const path = `/api/v1/organizations/${organization}/settings/catalog`;

  useEffect(()=>{if (editor) firstField.current?.focus();},[editor]);
  useEffect(()=>{
    if (editor || busy || !origin.current) return;
    origin.current.focus();
    origin.current=null;
  },[editor,busy]);

  async function load(next:typeof pages):Promise<void> {
    const response = await fetch(path+`?services=${next.services}&boxes=${next.boxes}`,{cache:"no-store"});
    if (!response.ok) throw new Error("Não foi possível carregar os cadastros.");
    const {data} = await response.json() as {data:StudioCatalog};
    if (next.services>1 && !data.services.length) return load({...next,services:next.services-1});
    if (next.boxes>1 && !data.boxes.length) return load({...next,boxes:next.boxes-1});
    setCatalog(data);
    setPages(next);
  }

  function closeEditor() {
    setEditor(undefined);
  }

  async function changePage(kind:Kind, number:number) {
    setBusy(true);
    setError("");
    try { await load({...pages,[kind]:number}); }
    catch { setError("Não foi possível mudar de página. Tente novamente."); }
    finally { setBusy(false); }
  }

  async function write(payload:unknown, message:string, next=pages) {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const response = await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
      const result = await response.json();
      if (!response.ok) {
        if (result.error?.code==="conflict") throw new Error("O cadastro mudou. Atualize a página antes de salvar novamente.");
        throw new Error(result.error?.message??"Não foi possível salvar o cadastro.");
      }
      setStatus(message);
      if (editor) closeEditor();
      try { await load(next); }
      catch { setError("A alteração foi salva. Recarregue a página para atualizar a lista."); }
    } catch (issue) {
      setError(issue instanceof Error?issue.message:"Não foi possível salvar o cadastro.");
    } finally { setBusy(false); }
  }

  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || busy) return;
    const element = event.currentTarget;
    const form = new FormData(element);
    const field = (key:string)=>String(form.get(key)??"").trim();
    function invalid(message:string, key:string) {
      setError(message);
      const control = element.elements.namedItem(key);
      if (control instanceof HTMLElement) control.focus();
    }
    const target = editor.row?{id:editor.row.id,revision:editor.row.revision}:undefined;
    const name = field("name");
    if (editor.kind==="services") {
      const price = parseDealAmount(field("price"));
      if (price==null) {
        invalid("Informe o preço base em reais, com até duas casas decimais. Use zero se não houver cobrança.","price");
        return;
      }
      const parseOptionalSizePrice = (fieldName: string, label: string): number | null | undefined => {
        const raw = field(fieldName);
        if (!raw) return null;
        const parsed = parseDealAmount(raw);
        if (parsed == null) {
          invalid(`Informe ${label} em reais, com até duas casas decimais, ou deixe vazio.`, fieldName);
          return undefined;
        }
        return parsed;
      };
      const priceHatch = parseOptionalSizePrice("price_hatch", "o preço para Hatch");
      if (priceHatch === undefined) return;
      const priceSedan = parseOptionalSizePrice("price_sedan", "o preço para Sedan");
      if (priceSedan === undefined) return;
      const priceSuv = parseOptionalSizePrice("price_suv", "o preço para SUV");
      if (priceSuv === undefined) return;
      const pricePicape = parseOptionalSizePrice("price_picape", "o preço para Picape");
      if (pricePicape === undefined) return;
      const duration = field("duration").replace(",",".");
      const value = studioServiceInput.safeParse({
        name,
        duration_value:/^\d{1,4}(?:\.\d{1,2})?$/.test(duration)?Number(duration):0,
        duration_unit:field("unit"),
        base_price_cents:price,
        is_package:form.get("is_package") === "on",
        package_items:field("package_items"),
        price_hatch_cents:priceHatch,
        price_sedan_cents:priceSedan,
        price_suv_cents:priceSuv,
        price_picape_cents:pricePicape,
      });
      if (!value.success) {
        const issue = value.error.issues[0];
        const pathKey = String(issue.path[0] ?? "name");
        const fieldMap: Record<string, string> = {
          duration_value: "duration",
          base_price_cents: "price",
          price_hatch_cents: "price_hatch",
          price_sedan_cents: "price_sedan",
          price_suv_cents: "price_suv",
          price_picape_cents: "price_picape",
        };
        invalid(issue.message, fieldMap[pathKey] ?? pathKey);
        return;
      }
      await write({action:"save_service",value:value.data,target},"Serviço salvo.",target?pages:{...pages,services:1});
    } else {
      const value = studioBoxInput.safeParse({name,description:field("description"),display_order:Number(field("order"))});
      if (!value.success) {
        const issue = value.error.issues[0];
        invalid(issue.message,issue.path[0]==="display_order"?"order":String(issue.path[0]));
        return;
      }
      await write({action:"save_box",value:value.data,target},"Cadastro salvo.",target?pages:{...pages,boxes:1});
    }
  }

  function open(next:Editor, button:HTMLElement) {
    origin.current=button;
    setStatus("");
    setError("");
    setEditor(next);
  }

  if (!catalog) return <p className="sa-card" role="status">Os catálogos do estúdio estão indisponíveis neste ambiente.</p>;
  return <>
    {(["services","boxes"] as const).map(kind=>{
      const services = kind==="services";
      const Icon = services?Clock3:Boxes;
      const rows = catalog[kind];
      const item = services?"serviço":resource.singular;
      const editing = editor?.kind===kind?editor:undefined;
      const more = services?catalog.moreServices:catalog.moreBoxes;
      return <section className="studio-settings-card sa-card" key={kind} aria-labelledby={`studio-${kind}`}>
        <div className="studio-card-heading">
          <Icon aria-hidden="true" size={20}/>
          <div><h2 id={`studio-${kind}`}>{services?"Serviços e preços base":resource.title}</h2>
            <p>{services?"Defina o valor de partida e o tempo necessário para os serviços do estúdio.":resource.description}</p></div>
        </div>
        {rows.length>0 ? <ul className="studio-setting-rows">{rows.map(row=>{
          const sizes = "duration_unit" in row ? sizePriceSummary(row) : "";
          return <li key={row.id}>
            <div><strong>{row.name}</strong>
              {"duration_unit" in row ? <>
                <span>{`${serviceDuration(row)} · ${formatDealAmount(row.base_price_cents)}`}</span>
                {row.is_package && <span className="studio-package-tag">Pacote / Combo</span>}
                {row.is_package && row.package_items && <span className="studio-package-items">{row.package_items}</span>}
                {sizes && <span className="studio-size-summary">{sizes}</span>}
              </> : <span>{[`Ordem ${row.display_order}`,row.description].filter(Boolean).join(" · ")}</span>}
            </div>
            <span className="studio-item-state">{row.active?"Ativo":"Desativado"}</span>
          <div className="sa-actions">
            <Button variant="secondary" disabled={busy||Boolean(editor)} aria-label={`Editar ${row.name}`} onClick={event=>open(
              "duration_unit" in row?{kind:"services",row}:{kind:"boxes",row},event.currentTarget,
            )}>Editar</Button>
            <Button variant="secondary" disabled={busy||Boolean(editor)} aria-label={`${row.active?"Desativar":"Reativar"} ${row.name}`} onClick={()=>{
              void write({action:"set_active",kind,target:{id:row.id,revision:row.revision},active:!row.active},
                row.active?`${row.name} foi desativado.`:`${row.name} está ativo.`);
            }}>{row.active?"Desativar":"Reativar"}</Button>
          </div>
        </li>;
        })}</ul> : <p className="studio-empty">{`Nenhum ${item} cadastrado.`}</p>}
        {(pages[kind]>1||more)&&<nav className="sa-actions" aria-label={`Páginas de ${services?"serviços":resource.plural}`}>
          <Button variant="secondary" disabled={busy||Boolean(editor)||pages[kind]===1} onClick={()=>void changePage(kind,pages[kind]-1)}>Anterior</Button>
          <span>Página {pages[kind]}</span>
          <Button variant="secondary" disabled={busy||Boolean(editor)||!more} onClick={()=>void changePage(kind,pages[kind]+1)}>Próxima</Button>
        </nav>}
        <Button variant="secondary" disabled={busy||Boolean(editor)} onClick={event=>open({kind},event.currentTarget)}>
          <Plus size={16} aria-hidden="true"/>{`Novo ${item}`}
        </Button>
        {editing&&<form key={editing.row?.id??"new"} className="sa-form studio-catalog-form" onSubmit={event=>void save(event)}>
          <h3>{editing.row?`Editar ${item}`:`Novo ${item}`}</h3>
          <Field ref={firstField} label={`Nome do ${item}`} name="name" help="" required maxLength={90} defaultValue={editing.row?.name}/>
          {editing.kind==="services"?<>
            <div className="studio-duration-fields">
              <Field label="Duração" name="duration" help="Ex.: 1,5 ou 2." inputMode="decimal" required maxLength={7} defaultValue={editing.row?.duration_value.toString().replace(".",",")}/>
              <label>Unidade de duração<select name="unit" defaultValue={editing.row?.duration_unit??"hours"}>
                <option value="hours">Horas</option><option value="days">Dias</option>
              </select></label>
            </div>
            <Field label="Preço base em reais" name="price" help="Ex.: 250,00." inputMode="decimal" required maxLength={13}
              defaultValue={dealAmountInput(editing.row?.base_price_cents??null)}/>
            <div className="studio-size-prices">
              {sizeFields.map(sizeField=><Field
                key={sizeField.name}
                label={sizeField.label}
                name={sizeField.name}
                help="Deixe vazio para usar o preço base."
                inputMode="decimal"
                maxLength={13}
                defaultValue={dealAmountInput(editing.row?.[`price_${sizeField.key}_cents`]??null)}
              />)}
            </div>
            <Checkbox name="is_package" defaultChecked={editing.row?.is_package??false}>Este cadastro é um pacote/combo</Checkbox>
            <label>Itens do pacote / combo (opcional)
              <textarea name="package_items" maxLength={400} rows={2}
                placeholder="Ex.: Lavagem descontaminante + Polimento técnico + Vitrificação 9H"
                defaultValue={editing.row?.package_items??""}/>
            </label>
          </>:<>
            <label>Descrição ou uso<textarea name="description" maxLength={400} rows={2} defaultValue={editing.row?.description}/></label>
            <Field label="Ordem de exibição" name="order" help="Números menores aparecem primeiro." type="number" min={0} max={9999} step={1} required
              defaultValue={editing.row?.display_order??0}/>
          </>}
          {error&&<p role="alert" className="studio-feedback">{error}</p>}
          <div className="sa-actions">
            <Button type="submit" disabled={busy}>{busy?"Salvando…":`Salvar ${item}`}</Button>
            <Button variant="secondary" disabled={busy} onClick={()=>{setError("");closeEditor();}}>Cancelar</Button>
          </div>
        </form>}
      </section>;
    })}
    {status&&<p role="status" className="studio-feedback">{status}</p>}
    {!editor&&error&&<p role="alert" className="studio-feedback">{error}</p>}
  </>;
}
