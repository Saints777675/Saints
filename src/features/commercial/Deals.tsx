"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button, Checkbox, Field } from "@/components/ui/controls";
import { configuration, initial, type Configuration } from "@/features/crm/templates";
import { displayDate } from "@/features/crm/follow-ups";
import { BudgetStart } from "@/features/crm/BudgetStart";
import { z } from "@/lib/validation.mjs";
import { dealAmountInput, formatDealAmount, parseDealAmount } from "./deal-money";
import { essentialStage, essentialStages } from "./essential-stages";
import { commercialCommand, commercialUrl, dealColumns, viewSettings, type CommercialCommand, type DealAmountTotals, type ViewSettings } from "./contracts";

type Pipeline = { id: string; name: string; configuration: Configuration; revision: number };
type Choice = { id: string; name: string };
type DealData = { rows: unknown[]; dealTotals?:DealAmountTotals|null; pipelines: Pipeline[]; contacts: Choice[]; members: { id: string; label: string }[]; views: { id: string; name: string; settings: unknown }[] };
type Dispatch = (payload: CommercialCommand) => Promise<unknown>;
type Save = (payload: CommercialCommand, success: string) => Promise<boolean>;
type Props = { essential:boolean; organization: string; data: DealData; record?: string; writable: boolean; dispatch: Dispatch;
  settings: ViewSettings; onSettings: (settings: ViewSettings) => void; filtered:boolean; onClearFilters:()=>void; page:number; openOnly?:boolean };

const outcomeText = { open: "Aberta", won: "Ganha", lost: "Perdida" };
const followAction = { complete: "Concluir retorno", reschedule: "Reagendar retorno", won: "Marcar como ganha", lost: "Marcar como perdida", reopen: "Reabrir negociação" } as const;
const columns = { contact: "Contato", amount_cents: "Valor estimado", owner_id: "Responsável", expected_close: "Previsão de fechamento", next_contact: "Próximo retorno", outcome: "Situação" };
const defaultStages = ["Novo lead", "Qualificação", "Primeiro contato", "Negociação", "Proposta enviada", "Fechado", "Perdido"];
const dealRow = z.object({
  id: z.uuid(), crm_id: z.uuid(), revision: z.int().positive(), title: z.string(), contact: z.string(), contact_id: z.uuid().nullable(),
  stage: z.string(), outcome: z.enum(["open", "won", "lost"]), owner_id: z.uuid().nullable(), amount_cents: z.number().nullable(),
  amount_confirmed_cents:z.number().nullable().default(null),
  expected_close: z.string().nullable(), next_contact: z.string().nullable(), next_action: z.string(), loss_reason: z.string(), notes: z.string(),
  tags: z.array(z.string()), custom_fields: z.record(z.string(), z.string()), favorite: z.boolean(), archived_at: z.string().nullable(),
});
type DealRow = z.infer<typeof dealRow>;
type Column = typeof dealColumns[number];

const field = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const lines = (value: string) => value.split(/\r?\n/u).map(line => line.trim()).filter(Boolean);
const errorMessage = (error: unknown) => error instanceof Error ? error.message : "Não foi possível concluir. Tente novamente.";

function PipelineEditor({ model, dispatch }: { model?: Pipeline; dispatch: Dispatch }) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    const parsed = configuration.safeParse({
      ...(model?.configuration ?? initial), name: field(form, "name"),
      stages: lines(field(form, "stages")), fields: lines(field(form, "fields")),
    });
    if (!parsed.success) { setMessage("Informe um nome e até oito etapas e campos distintos. Use uma linha por item."); return; }
    setPending(true);
    try {
      await dispatch({ action: "save_pipeline", id: model?.id, revision: model?.revision, configuration: parsed.data });
      setMessage(model ? "Funil atualizado." : "Funil criado.");
    } catch (error) { setMessage(errorMessage(error)); }
    finally { setPending(false); }
  }
  return <form className="sa-form" onSubmit={event => void save(event)}>
    <Field name="name" label="Nome do funil" required minLength={2} maxLength={80} defaultValue={model?.name} help=""/>
    <label>Etapas do funil<textarea name="stages" required maxLength={328} defaultValue={(model?.configuration.stages ?? defaultStages).join("\n")}/></label>
    <small>Escreva uma etapa por linha. A ordem das linhas define a ordem do funil.</small>
    <label>Campos personalizados<textarea name="fields" required maxLength={328} defaultValue={(model?.configuration.fields ?? initial.fields).join("\n")}/></label>
    <Button type="submit" disabled={pending}>{pending ? "Salvando…" : "Salvar funil"}</Button>
    {message && <p role="status">{message}</p>}
  </form>;
}

function Pipelines({ data, dispatch }: { data: DealData; dispatch: Dispatch }) {
  const [choice, setChoice] = useState("");
  const model = data.pipelines.find(item => item.id === choice);
  return <details className="sa-card"><summary>Configurar funis</summary>
    <div className="sa-form"><label>Funil para editar<select value={choice} onChange={event => setChoice(event.target.value)}>
      <option value="">Criar outro funil</option>{data.pipelines.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select></label></div>
    <PipelineEditor key={model ? `${model.id}:${model.revision}` : "novo"} model={model} dispatch={dispatch}/>
  </details>;
}

function DealEditor({ organization, item, data, defaultFunnel, dispatch }: { organization: string; item?: DealRow; data: DealData; defaultFunnel?: string; dispatch: Dispatch }) {
  const [chosenFunnel, setFunnel] = useState<string>();
  const [saved, setSaved] = useState<string>();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const pipeline = data.pipelines.find(model => model.id === (item?.crm_id ?? chosenFunnel ?? defaultFunnel)) ?? (item ? undefined : data.pipelines[0]);
  const funnel = pipeline?.id ?? "";
  const stages = pipeline?.configuration.stages ?? [];
  const fields = pipeline?.configuration.fields ?? [];
  const contacts = item?.contact_id && !data.contacts.some(contact => contact.id === item.contact_id)
    ? [{ id: item.contact_id, name: item.contact }, ...data.contacts] : data.contacts;
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    const amount = parseDealAmount(field(form, "amount_cents"));
    if (amount===undefined) { setMessage("Informe o valor em reais com até duas casas decimais."); return; }
    const payload = commercialCommand.safeParse({ action: "save_deal", id: item?.id, revision: item?.revision, funnel,
      deal: {
        title: field(form, "title"), contact_id: field(form, "contact_id"), stage: field(form, "stage"),
        amount_cents: amount,
        owner_id: field(form, "owner_id") || null, expected_close: field(form, "expected_close") || null,
        next_contact: field(form, "next_contact") || null, next_action: field(form, "next_action"), loss_reason: field(form, "loss_reason"),
        notes: field(form, "notes"), tags: field(form, "tags").split(",").map(tag => tag.trim()).filter(Boolean),
        custom_fields: Object.fromEntries(fields.map((label, index) => [label, field(form, `custom-${index}`)]).filter(([, value]) => value)),
      },
    });
    if (!payload.success) { setMessage("Confira o contato, a etapa, os valores e as datas. Use até oito tags de 32 caracteres."); return; }
    setPending(true);
    try {
      const result = await dispatch(payload.data);
      if (typeof result === "object" && result && "id" in result && typeof result.id === "string") setSaved(result.id);
      setMessage(item ? "Negociação atualizada." : "Negociação criada neste espaço.");
    } catch (error) { setMessage(errorMessage(error)); }
    finally { setPending(false); }
  }

  if (!data.pipelines.length) return <p>Crie um funil para registrar a primeira negociação.</p>;
  if (!contacts.length) return <p>Cadastre um <Link href={commercialUrl(organization, "contacts", { new: true })} prefetch={false}>contato</Link> para vincular à negociação.</p>;
  return <form className="sa-form" onSubmit={event => void save(event)}>
    <Field name="title" label="Nome da negociação" help="" required maxLength={90} defaultValue={item?.title}/>
    <label>Contato<select name="contact_id" required defaultValue={item?.contact_id ?? ""}><option value="" disabled>Selecione o contato</option>
      {contacts.map(contact => <option key={contact.id} value={contact.id}>{contact.name}</option>)}
    </select></label>
    <label>Funil<select name="funnel" required disabled={Boolean(item)} value={funnel} onChange={event => setFunnel(event.target.value)}>
      {data.pipelines.map(model => <option key={model.id} value={model.id}>{model.name}</option>)}
    </select></label>
    <label>Etapa<select key={funnel} name="stage" required defaultValue={item && stages.includes(item.stage) ? item.stage : stages[0] ?? ""}>
      <option value="" disabled>Selecione a etapa</option>{stages.map(stage => <option key={stage}>{stage}</option>)}
    </select></label>
    <Field name="amount_cents" label="Valor estimado em reais" help="Ex.: 1490,00." inputMode="decimal" maxLength={13}
      defaultValue={dealAmountInput(item?.amount_cents??null)}/>
    <label>Responsável<select name="owner_id" defaultValue={item?.owner_id ?? ""}><option value="">Sem responsável</option>
      {data.members.map(member => <option key={member.id} value={member.id}>{member.label}</option>)}
    </select></label>
    <Field name="expected_close" label="Previsão de fechamento" type="date" min="1900-01-01" max="9999-12-31" help="" defaultValue={item?.expected_close ?? ""}/>
    <Field name="next_contact" label="Próximo retorno" type="date" min="1900-01-01" max="9999-12-31" help="" defaultValue={item?.next_contact ?? ""}/>
    <Field name="next_action" label="Próxima ação" help="" maxLength={140} defaultValue={item?.next_action}/>
    <details><summary>Tags, notas e campos do funil</summary>
      <Field name="tags" label="Tags" help="Separe por vírgula." maxLength={263} defaultValue={item?.tags.join(", ")}/>
      <label>Notas da negociação<textarea name="notes" maxLength={2000} defaultValue={item?.notes}/></label>
      <Field name="loss_reason" label="Motivo de perda" help="" maxLength={240} defaultValue={item?.loss_reason}/>
      {fields.map((label, index) => <Field key={`${funnel}:${label}`} name={`custom-${index}`} label={label} help="" maxLength={250}
        defaultValue={item?.custom_fields[label] ?? ""}/>) }
    </details>
    <Button type="submit" disabled={pending || (!item && Boolean(saved))}>{pending ? "Salvando…" : "Salvar negociação"}</Button>
    {message && <p role="status">{message}</p>}
    {!item && saved && <Link href={commercialUrl(organization, "opportunities", { id: saved })} prefetch={false}>Abrir negociação</Link>}
  </form>;
}

function ViewControls({ settings, onSettings, data, dispatch, writable }: Pick<Props, "settings" | "onSettings" | "data" | "dispatch" | "writable">) {
  const [view, setView] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  async function update(payload: CommercialCommand) {
    if (pending) return;
    setPending(true);
    try {
      await dispatch(payload);
      setMessage(payload.action === "delete_view" ? "Visualização removida." : "Visualização salva.");
      if (payload.action === "delete_view") setView("");
    } catch (error) { setMessage(errorMessage(error)); }
    finally { setPending(false); }
  }
  return <section className="sa-card" aria-label="Visualização das negociações">
    <div className="sa-actions" role="group" aria-label="Formato da visualização">
      {([["board", "Kanban"], ["table", "Tabela"], ["list", "Lista"]] as const).map(([layout, label]) =>
        <Button key={layout} variant={settings.layout === layout ? "primary" : "secondary"} aria-pressed={settings.layout === layout}
          onClick={() => onSettings({ ...settings, layout })}>{label}</Button>)}
    </div>
    <details><summary>Organizar visualização</summary><div className="sa-form">
      <label>Agrupar por<select value={settings.group} onChange={event => onSettings({ ...settings, group: event.target.value as ViewSettings["group"] })}>
        <option value="stage">Etapa</option><option value="owner">Responsável</option><option value="outcome">Situação</option>
      </select></label>
      <fieldset><legend>Colunas visíveis</legend>{dealColumns.map(column => <Checkbox key={column} checked={settings.columns.includes(column)}
        disabled={settings.columns.length === 1 && settings.columns.includes(column)}
        onChange={event => onSettings({ ...settings, columns: event.target.checked ? [...settings.columns, column] : settings.columns.filter(item => item !== column) })}>
        {columns[column]}</Checkbox>)}</fieldset>
      {data.views.length > 0 && <label>Visualizações salvas<select value={view} onChange={event => {
        const selected = event.target.value;
        setView(selected);
        const parsed = viewSettings.safeParse(data.views.find(item => item.id === selected)?.settings);
        if (parsed.success) onSettings(parsed.data);
      }}><option value="">Escolha uma visualização</option>{data.views.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
      {writable && <form className="sa-form" onSubmit={event => {
        event.preventDefault();
        void update({ action: "save_view", name: field(new FormData(event.currentTarget), "view_name"), settings });
      }}><Field name="view_name" label="Nome da visualização" help="" required maxLength={60}/>
      <Button type="submit" disabled={pending}>Salvar visualização atual</Button></form>}
      {writable && view && <Button variant="secondary" disabled={pending} onClick={() => void update({ action: "delete_view", id: view })}>Remover visualização salva</Button>}
      {message && <p role="status">{message}</p>}
    </div></details>
  </section>;
}

function DealFollowUp({ item, pending, save }: { item: DealRow; pending: boolean; save: Save }) {
  const [kind, setKind] = useState<keyof typeof followAction>(item.outcome === "open" ? "complete" : "reopen");
  const scheduling = kind === "complete" || kind === "reschedule";
  const choices = item.outcome === "open" ? ["complete", "reschedule", "won", "lost"] as const : ["reopen"] as const;
  return <details><summary>Registrar retorno ou resultado</summary>
    <form className="sa-form" onSubmit={event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      void save({ action: "follow_deal", id: item.id, funnel: item.crm_id, revision: item.revision, kind,
        date: scheduling ? field(form, "follow_date") || null : null,
        note: field(form, "follow_note"), request: crypto.randomUUID() }, "Acompanhamento atualizado.");
    }}>
      <label>Ação de acompanhamento<select value={kind} onChange={event => setKind(event.target.value as keyof typeof followAction)}>
        {choices.map(choice => <option value={choice} key={choice}>{followAction[choice]}</option>)}
      </select></label>
      {scheduling && <Field name="follow_date" label="Nova data do retorno" type="date" min="1900-01-01" max="9999-12-31"
        required={kind === "reschedule"} help={kind === "complete" ? "Deixe em branco se ainda não houver próximo contato." : ""}/>}
      <label>{kind === "lost" ? "Motivo no histórico" : "Nota no histórico"}
        <textarea name="follow_note" maxLength={kind === "lost" ? 240 : 500} required={kind === "lost"} defaultValue={kind === "lost" ? item.loss_reason : ""} key={kind}/>
      </label>
      <Button type="submit" disabled={pending}>Confirmar acompanhamento</Button>
    </form>
  </details>;
}

function DealValue({item,editable,available,pending,save}:{
  item:DealRow;editable:boolean;available:boolean;pending:boolean;save:Save;
}) {
  const editorId=useId();
  const fieldRef=useRef<HTMLInputElement>(null);
  const editButton=useRef<HTMLButtonElement>(null);
  const [editing,setEditing]=useState(false);
  const [error,setError]=useState("");
  const closed=essentialStage(item.stage,item.outcome)==="Fechado / Agendado";
  const confirmed=item.amount_confirmed_cents!==null;
  const action=closed ? confirmed ? "Editar valor" : "Confirmar valor" : "Editar valor";
  useEffect(()=>{if(editing)fieldRef.current?.focus();},[editing]);

  function close() {
    setEditing(false);
    setError("");
    editButton.current?.focus();
  }

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cents=parseDealAmount(field(new FormData(event.currentTarget),"deal_amount"));
    if (cents===undefined || (closed && cents===null)) {
      setError("Informe um valor em reais com até duas casas decimais.");
      return;
    }
    setError("");
    const saved=await save({action:"set_deal_amount",id:item.id,revision:item.revision,amount_cents:cents,confirm:closed},
      closed ? "Valor confirmado." : "Valor atualizado.");
    if (saved) close();
  }

  return <div className="commercial-deal-value">
    <dl><div className="sa-row"><dt>{available && confirmed ? "Valor confirmado" : "Valor estimado"}</dt>
      <dd>{item.amount_cents===null ? "Sem valor" : formatDealAmount(item.amount_cents)}</dd>
    </div></dl>
    {available && closed && !confirmed && <p className="commercial-value-pending">Valor pendente de confirmação</p>}
    {available && editable && <>
      <Button ref={editButton} type="button" variant="secondary" aria-expanded={editing}
        aria-controls={editing ? editorId : undefined} disabled={pending && !editing}
        aria-label={action + " de " + item.title} onClick={()=>{if(editing)close();else setEditing(true);}}>
        {action}
      </Button>
      {editing && <form id={editorId} className="sa-form" onSubmit={event=>void submit(event)}>
        <Field ref={fieldRef} label="Valor em reais" name="deal_amount" defaultValue={dealAmountInput(item.amount_cents)}
          inputMode="decimal" maxLength={13} required={closed} readOnly={pending} error={error||undefined}
          help={closed ? "Confira o valor acordado com o cliente." : "Ex.: 1490,00. Deixe em branco para retirar o valor."}
          onChange={()=>{if(error)setError("");}}/>
        <div className="sa-actions">
          <Button type="submit" disabled={pending}>{closed ? "Confirmar valor" : "Salvar valor"}</Button>
          <Button type="button" variant="secondary" disabled={pending} onClick={close}>Cancelar</Button>
        </div>
      </form>}
    </>}
  </div>;
}

export function Deals({ organization, data, record, writable, dispatch, settings, onSettings, essential, filtered, onClearFilters, page, openOnly }: Props) {
  const heading = useId();
  const dealHeading=useRef<HTMLHeadingElement>(null);
  const movedControl=useRef<string>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmationRevision, resetConfirmation] = useState(0);
  const [dragging, setDragging] = useState<string>();
  const [hovered, setHovered] = useState<string>();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(()=>{
    if (!movedControl.current) return;
    const control=document.getElementById(movedControl.current) ?? dealHeading.current;
    if (document.activeElement===document.body) control?.focus();
    movedControl.current=null;
  },[data]);
  const items = data.rows.flatMap(value => { const result = dealRow.safeParse(value); return result.success ? [result.data] : []; });
  const current = record ? items.find(item => item.id === record) : undefined;
  const selected = items.filter(item => selectedIds.includes(item.id));
  const modelFor = (item: DealRow) => data.pipelines.find(model => model.id === item.crm_id);
  const memberLabel = (id: string | null) => data.members.find(member => member.id === id)?.label ?? "Sem responsável";
  const sameFunnel = selected.length > 0 && selected.every(item => item.crm_id === selected[0].crm_id);
  const bulkStages = sameFunnel ? modelFor(selected[0])?.configuration.stages ?? [] : [];
  const activePipeline = data.pipelines.find(model => model.id === settings.funnel);
  const shownModels = new Set(items.map(item => item.crm_id));
  const modelsForStages = activePipeline ? [activePipeline] : shownModels.size
    ? data.pipelines.filter(model => shownModels.has(model.id)) : data.pipelines.slice(0, 1);
  const totals = data.dealTotals;
  const stageGroups = [...new Set([...modelsForStages.flatMap(model => model.configuration.stages),
    ...items.map(item => item.stage), ...(totals??[]).map(item=>item.stage)])];
  const closedTotals = (totals??[]).filter(item=>essentialStage(item.stage,item.outcome)==="Fechado / Agendado");
  const totalClosed = closedTotals.reduce((count,item)=>count+item.deals,0);
  const totalConfirmed = closedTotals.reduce((count,item)=>count+item.confirmed_deals,0);
  const grouped = new Map<string, DealRow[]>();
  for (const item of items) {
    const key = essential ? essentialStage(item.stage,item.outcome) : settings.group === "stage" ? item.stage : settings.group === "owner" ? item.owner_id ?? "" : item.outcome;
    const group = grouped.get(key);
    if (group) group.push(item);
    else grouped.set(key, [item]);
  }
  const groups = essential ? essentialStages.map(stage=>[stage,stage] as const) : settings.group === "stage" ? stageGroups.map(stage => [stage, stage] as const)
    : settings.group === "owner" ? [...grouped.keys()].map(id => [id, memberLabel(id)] as const)
      : Object.entries(outcomeText);
  const groupRecords = (group: string) => grouped.get(group) ?? [];
  const board = settings.layout === "board";
  function columnAmounts(group:string) {
    if (!totals || (!essential && settings.group==="owner")) return null;
    const category = essential ? group : settings.group==="stage" ? essentialStage(group) : group==="won" ? "Fechado / Agendado" : null;
    const rows = totals.filter(item=>{
      const key = essential ? essentialStage(item.stage,item.outcome) : settings.group==="stage" ? item.stage : item.outcome;
      return key===group;
    });
    const estimated = rows.filter(item=>essentialStage(item.stage,item.outcome)==="Em Orçamento");
    const closed = rows.filter(item=>essentialStage(item.stage,item.outcome)==="Fechado / Agendado");
    return <div className="commercial-column-values" aria-live="polite">
      {(category==="Em Orçamento"||estimated.length>0)&&<p>Total estimado <strong>{formatDealAmount(estimated.reduce((cents,item)=>cents+item.amount_cents,0))}</strong></p>}
      {(category==="Fechado / Agendado"||closed.length>0)&&<p>Total confirmado <strong>{formatDealAmount(closed.reduce((cents,item)=>cents+item.confirmed_cents,0))}</strong></p>}
    </div>;
  }
  const stageForGroup = (item:DealRow, group:string) => {
    const stages=modelFor(item)?.configuration.stages??[];
    return essential?stages.find(stage=>essentialStage(stage)===group):stages.find(stage=>stage===group);
  };

  function cell(item: DealRow, column: Column) {
    if (column === "owner_id") return memberLabel(item.owner_id);
    if (column === "amount_cents") return item.amount_cents === null ? "—" : formatDealAmount(item.amount_cents);
    if (column === "next_contact") return item.next_contact ? displayDate(item.next_contact) : "Sem data";
    if (column === "expected_close") return item.expected_close ? displayDate(item.expected_close) : "—";
    if (column === "outcome") return outcomeText[item.outcome];
    return item.contact || "—";
  }

  async function save(payload: CommercialCommand, success: string) {
    if (pending) return false;
    setPending(true);
    setMessage("");
    try {
      await dispatch(payload);
      setMessage(success);
      if (payload.action === "bulk_deals") setSelectedIds([]);
      return true;
    } catch (error) { setMessage(errorMessage(error)); return false; }
    finally { setPending(false); }
  }

  async function move(item: DealRow, stage: string, control?:HTMLSelectElement) {
    if (pending || !writable || item.stage === stage || !modelFor(item)?.configuration.stages.includes(stage)) return;
    if (control && document.activeElement===control) movedControl.current=control.id;
    if (!await save({ action: "move_deal", id: item.id, revision: item.revision, stage }, "Etapa atualizada.")) movedControl.current=null;
  }

  const selection = (item: DealRow) => <Checkbox checked={selectedIds.includes(item.id)} disabled={pending}
    onChange={event => setSelectedIds(current => event.target.checked ? [...current, item.id] : current.filter(id => id !== item.id))}>
    Selecionar {item.title}</Checkbox>;
  const titleLink = (item: DealRow) => <Link href={commercialUrl(organization, "opportunities", { id: item.id })} prefetch={false}>{item.title}</Link>;
  const position = (item: DealRow) => {
    const stages=modelFor(item)?.configuration.stages??[];
    const options=essential?essentialStages.flatMap(group=>{
      const value=essentialStage(item.stage)===group ? item.stage : stageForGroup(item,group);
      return value ? [[value,group] as const] : [];
    }):stages.map(stage=>[stage,stage] as const);
    const missing=!options.some(([stage])=>stage===item.stage);
    return writable && !item.archived_at && (!essential||item.outcome==="open") && <label>Etapa<select
      id={`deal-stage-${item.id}`} aria-label={"Etapa de "+item.title} className="sa-input commercial-stage-control"
      value={item.stage} aria-disabled={pending || undefined}
      onChange={event => void move(item, event.target.value, event.currentTarget)}>
    {missing && <option value={item.stage}>{item.stage}</option>}
    {options.map(([stage,label]) => <option key={stage} value={stage}>{label}</option>)}
  </select></label>;
  };
  const card = (item: DealRow) => <article className="sa-deal" key={item.id} draggable={writable && settings.layout === "board" && settings.group === "stage" && (!essential||item.outcome==="open")}
    onDragStart={event => { event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", item.id); setDragging(item.id); }}
    onDragEnd={() => { setDragging(undefined); setHovered(undefined); }}>
    <h4>{titleLink(item)}</h4>
    <dl>
      <div className="sa-row"><dt>Contato</dt><dd>{cell(item,"contact")}</dd></div>
      <div className="sa-row"><dt>Etapa</dt><dd>{essential?essentialStage(item.stage,item.outcome):item.stage}</dd></div>
      <div className="sa-row"><dt>Próximo retorno</dt><dd>{cell(item,"next_contact")}</dd></div>
      {!essential&&settings.columns.filter(column=>column!=="contact"&&column!=="next_contact"&&(!board||column!=="amount_cents"))
        .map(column => <div key={column} className="sa-row"><dt>{columns[column]}</dt><dd>{cell(item, column)}</dd></div>)}
    </dl>
    {board&&<DealValue item={item} available={Boolean(totals)} editable={writable&&!item.archived_at} pending={pending} save={save}/>}
    {position(item)}{!essential&&writable && selection(item)}
    {writable&&!item.archived_at&&<Link className="button secondary commercial-mobile-proposal" prefetch={false}
      aria-label={"Preparar proposta de "+item.title}
      href={commercialUrl(organization,"proposals",{new:true,deal:item.id})}>Preparar proposta</Link>}
  </article>;

  if (record) {
    if (!current) return <p>Negociação indisponível neste espaço.</p>;
    return <section className="sa-card" aria-labelledby={heading}>
      <div className="sa-row"><h2 id={heading}>{current.title}</h2><span>{outcomeText[current.outcome]}</span></div>
      <p>{essential?essentialStage(current.stage,current.outcome):[modelFor(current)?.name,current.stage].filter(Boolean).join(" · ")}{current.archived_at ? " · Arquivada" : ""}</p>
      <dl>{dealColumns.map(column => <div key={column} className="sa-row"><dt>{columns[column]}</dt><dd>{cell(current, column)}</dd></div>)}</dl>
      {current.contact_id && <Link href={commercialUrl(organization, "contacts", { id: current.contact_id })} prefetch={false}>Abrir perfil do contato</Link>}
      {current.next_action && <p>Próxima ação · {current.next_action}</p>}
      {current.loss_reason && <p>Motivo de perda · {current.loss_reason}</p>}
      {current.notes && <p>{current.notes}</p>}
      {current.tags.length > 0 && <p>Tags · {current.tags.join(", ")}</p>}
      {Object.keys(current.custom_fields).length > 0 && <dl>{Object.entries(current.custom_fields).map(([key, value]) => <div key={key} className="sa-row"><dt>{key}</dt><dd>{value}</dd></div>)}</dl>}
      {writable && <><div className="sa-actions">{!current.archived_at&&<Link className="button" prefetch={false}
        href={commercialUrl(organization, "proposals", { new: true, deal: current.id })}>Preparar proposta</Link>}
        <Button variant="secondary" disabled={pending} onClick={() => void save({ action: "set_flag", flag: "favorite", enabled: !current.favorite,
          id: current.id, revision: current.revision, resource: "deal" }, current.favorite ? "Favorito removido." : "Negociação favoritada.")}>
          {current.favorite ? "Remover favorito" : "Favoritar"}</Button>
        <Button variant="secondary" disabled={pending} onClick={() => void save({ action: "set_flag", flag: "archive", enabled: !current.archived_at,
          id: current.id, revision: current.revision, resource: "deal" }, current.archived_at ? "Negociação restaurada." : "Negociação arquivada.")}>
          {current.archived_at ? "Restaurar negociação" : "Arquivar negociação"}</Button>
      </div><details><summary>Editar negociação</summary><DealEditor key={current.revision} organization={organization} item={current} data={data} dispatch={dispatch}/></details>
        {!current.archived_at && <DealFollowUp key={current.outcome} item={current} pending={pending} save={save}/>}
      </>}
      {message && <p role="status">{message}</p>}
    </section>;
  }

  return <section className="commercial-deals" aria-labelledby={heading}>
    <h2 id={heading} ref={dealHeading} tabIndex={-1}>Negociações</h2>
    <div className="commercial-deal-tools">
    {essential&&<div className="sa-actions">
      {writable&&<Link className="button" href={commercialUrl(organization,"leads",{new:true})} prefetch={false}>Novo lead</Link>}
      <Link className="button secondary" href={commercialUrl(organization,"leads")} prefetch={false}>Ver leads</Link>
    </div>}
    {!essential&&writable && <Pipelines data={data} dispatch={dispatch}/>}
    {!essential&&writable && <details className="sa-card" id="nova-negociacao"><summary>Nova negociação</summary>
      <DealEditor key={settings.funnel ?? "geral"} organization={organization} data={data} defaultFunnel={settings.funnel} dispatch={dispatch}/>
    </details>}
    {!essential&&<ViewControls data={data} dispatch={dispatch} settings={settings} onSettings={onSettings} writable={writable}/>}
    {!essential&&selected.length > 0 && writable && <details className="sa-card"><summary>Ações em lote · {selected.length} selecionadas</summary>
      <form className="sa-form" onChange={event => {
        if (event.target instanceof HTMLSelectElement) resetConfirmation(revision => revision + 1);
      }} onSubmit={event => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const stage = field(form, "stage");
        const change = field(form, "operation");
        if (change === "stage" && !stage) { setMessage("Escolha a etapa de destino."); return; }
        if (form.get("confirmed") !== "on") return;
        const records = selected.map(({ id, revision }) => ({ id, revision }));
        if (change === "stage") void save({ action: "bulk_deals", records, stage, confirm: true }, "Etapas atualizadas.");
        if (change === "archive" || change === "restore") void save({ action: "bulk_deals", records, archive: change === "archive", confirm: true }, "Seleção atualizada.");
      }}>
        <label>Ação<select name="operation"><option value="archive">Arquivar</option><option value="restore">Restaurar</option>
          {bulkStages.length > 0 && <option value="stage">Mover para outra etapa</option>}
        </select></label>
        {bulkStages.length > 0 && <label>Etapa de destino para movimentação<select name="stage">
          <option value="">Escolha a etapa</option>{bulkStages.map(stage => <option key={stage}>{stage}</option>)}
        </select></label>}
        <Checkbox key={JSON.stringify([confirmationRevision,selected.map(item=>[item.id,item.revision])])} name="confirmed" required>Aplicar a ação às {selected.length} negociações selecionadas.</Checkbox>
        <Button type="submit" disabled={pending}>Confirmar ação em lote</Button>
      </form>
    </details>}
    </div>
    {message && <p role="status">{message}</p>}
    {items.length===0&&<div className="sa-card">
      {filtered?<><p>Nenhum orçamento com os filtros atuais.</p><Button variant="secondary" onClick={onClearFilters}>Limpar filtros</Button></>
        :page>1?<p>Sem orçamentos nesta página. Volte à página anterior.</p>
        :<><p>{openOnly?"Nenhum orçamento em aberto. Consulte todas as negociações para ver pedidos encerrados."
          :"Ainda não há orçamentos neste espaço. Ex.: Instalação de ventilador."}</p>
          {writable&&<BudgetStart organization={organization}/>}</>}
    </div>}
    {board&&totalClosed>0&&<p role="status" className="commercial-value-coverage">
      {totalConfirmed} de {totalClosed} cards fechados com valor confirmado ({Math.round(totalConfirmed/totalClosed*100)}%) · filtros atuais
    </p>}
    {board ? <div className={essential?"commercial-board commercial-board-essential":"commercial-board"} role="region" aria-label="Quadro de negociações" tabIndex={0}>{groups.map(([group, label]) => {
      const row = items.find(item => item.id === dragging);
      return <section className="sa-card" key={group} aria-label={label} data-drop-target={hovered === group || undefined}
        onDragOver={event => {
          if (settings.group !== "stage" || !row || !stageForGroup(row,group)) return;
          event.preventDefault(); event.dataTransfer.dropEffect = "move"; setHovered(group);
        }} onDrop={event => {
          if (!row || settings.group !== "stage") return;
          const stage=stageForGroup(row,group);
          event.preventDefault(); setDragging(undefined); setHovered(undefined);
          if (stage) void move(row,stage);
        }}><h3>{label}</h3>{columnAmounts(group)}{hovered === group && <p>Solte para mover.</p>}
        {groupRecords(group).map(card)}{!groupRecords(group).length && <p>Sem negociações nesta página.</p>}
      </section>;
    })}</div> : groups.filter(([group]) => groupRecords(group).length > 0).map(([group, label]) => <section key={group} className="sa-card" aria-label={label}>
      <h3>{label}</h3>{settings.layout === "list" ? groupRecords(group).map(card) : <div className="commercial-table" role="region" aria-label={`Tabela de ${label}`} tabIndex={0}>
        <table role="table"><thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Negociação</th>
          {settings.columns.map(column => <th key={column} role="columnheader" scope="col">{columns[column]}</th>)}
          {writable && <th role="columnheader" scope="col">Editar etapa</th>}</tr></thead>
          <tbody role="rowgroup">{groupRecords(group).map(item => <tr role="row" key={item.id}>
          <th role="rowheader" scope="row">{titleLink(item)}{writable && selection(item)}</th>
          {settings.columns.map(column => <td key={column} role="cell">
            <span className="commercial-table-label" aria-hidden="true">{columns[column]}</span>{cell(item, column)}
          </td>)}
          {writable && <td role="cell">{position(item)}</td>}
        </tr>)}</tbody></table>
      </div>}
    </section>)}
  </section>;
}
