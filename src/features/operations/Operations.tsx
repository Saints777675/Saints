"use client";
import {useState} from "react";
import {Button,Field} from "@/components/ui/controls";
import { sampleDeals } from "@/features/crm/samples";
import { automationTemplates as models,classifyDocument,simulateLocally,simulation,type Simulation } from "./simulation";

export function Automations({view}:{view?:string}={}){
 const [trigger,setTrigger]=useState<string>(models[0][0]),[action,setAction]=useState<string>(models[0][1]),[field,setField]=useState("");
 const [condition,setCondition]=useState<Simulation["condition"]>("always");
 const [flows,setFlows]=useState<Array<Simulation&{id:string}>>([]),[history,setHistory]=useState<string[]>([]),[result,setResult]=useState("");
 const draft={trigger,action,field,condition};
 function simulate(flow:unknown){
  try{
   const {summary}=simulateLocally(flow);
   setResult(summary);setHistory(current=>[summary,...current].slice(0,20));
  }catch{setResult("Confira o gatilho, a ação e o campo de exemplo.");}
 }
 return <><h1>{view==="new"?"Nova automação":view==="templates"?"Templates de automação":view==="history"?"Histórico de simulações":"Automações"}</h1><p>Monte um fluxo e veja o resultado de exemplo. A simulação acontece nesta página.</p>
 <details className="sa-card" open={view==="templates"?true:undefined}><summary>Biblioteca de templates</summary><ul className="sa-list">{models.map(([from,to])=><li key={from}><Button variant="secondary" onClick={()=>{setTrigger(from);setAction(to);setResult("Modelo selecionado: "+from);}}>{from} → {to}</Button></li>)}</ul></details>
 <form className="sa-card sa-form" onSubmit={event=>{
  event.preventDefault();
  const model=simulation.safeParse(draft);
  if(!model.success){setResult("Confira os dados do fluxo.");return;}
  if(flows.length>=20){setResult("A sessão aceita até 20 fluxos.");return;}
  setFlows([...flows,{id:crypto.randomUUID(),...model.data}]);setResult("Fluxo salvo na sessão.");
 }}>
 <h2>Criar automação</h2><label>Quando acontecer<select value={trigger} onChange={e=>setTrigger(e.target.value)}>{models.map(([from])=><option key={from}>{from}</option>)}</select></label>
 <label>Fazer<select value={action} onChange={e=>setAction(e.target.value)}>{models.map(([,to])=><option key={to}>{to}</option>)}</select></label>
 <label>Condição<select value={condition} onChange={e=>setCondition(e.target.value as Simulation["condition"])}><option value="always">Sempre</option><option value="field_present">Somente com campo preenchido</option></select></label>
 <Field label="Campo de exemplo" help="Use apenas dados fictícios." maxLength={80} value={field} onChange={e=>setField(e.target.value)}/>
 <div className="sa-row"><Button type="submit">Salvar fluxo</Button><Button variant="secondary" onClick={()=>simulate(draft)}>Executar simulação</Button></div></form>
 <div className="sa-card"><h2>Meus fluxos</h2>{!flows.length&&<p>Nenhum fluxo salvo nesta sessão.</p>}<ul className="sa-list">{flows.map(({id,...flow})=><li key={id}><p>{flow.trigger} → {flow.action} · Pronto para simular</p><Button variant="secondary" onClick={()=>simulate(flow)}>Simular {flow.trigger}</Button></li>)}</ul></div>
 <section className="sa-card"><h2>Histórico demonstrativo</h2><p role="status">{result}</p><ul className="sa-list">{history.map((line,i)=><li key={i}>{line}</li>)}</ul></section></>;
}
const threads=[
 {name:"Rafa · Oficina Horizonte",topic:"Orçamento",text:"Posso receber um orçamento para manutenção?",suggestion:"Posso organizar as informações necessárias para analisar o orçamento."},
 {name:"Lia · Estúdio Aurora",topic:"Agendamento",text:"Há horário disponível nesta semana?",suggestion:"Posso conferir as opções de horário com a equipe."},
 {name:"Davi · Casa Brisa",topic:"Acompanhamento",text:"Gostaria de saber o andamento do pedido.",suggestion:"Posso solicitar uma atualização sobre o pedido."},
];
export function Support({view}:{view?:string}={}){
 const [index,setIndex]=useState(0),[priority,setPriority]=useState("Normal"),[draft,setDraft]=useState(""),[notice,setNotice]=useState("");
 const [statuses,setStatuses]=useState<string[]>(threads.map(()=>"Aberta"));
 const item=threads[index];
 return <><h1>{view==="inbox"?"Caixa de entrada":view==="conversations"?"Conversas":view==="analytics"?"Indicadores de atendimento":"Atendimento"}</h1><p>{statuses.filter(status=>status==="Aberta").length} conversas abertas · Fictícias</p>
 {view==="analytics"&&<section className="sa-card"><h2>Distribuição na sessão</h2><p>{statuses.filter(status=>status!=="Aberta").length} transferências simuladas · {threads.length} contatos de exemplo.</p></section>}
 <div className="sa-card"><h2>Caixa de entrada</h2><div className="sa-row">{threads.map(({name},i)=><Button aria-pressed={i===index} variant={i===index?"primary":"secondary"} key={name} onClick={()=>{setIndex(i);setDraft("");setPriority("Normal");setNotice("");}}>{name}</Button>)}</div></div>
 <section className="sa-card"><h2>{item.name}</h2><p>{item.topic} · {statuses[index]}</p><blockquote className="sa-deal">{item.text}</blockquote><label>Prioridade <select className="sa-input" value={priority} onChange={e=>setPriority(e.target.value)}><option>Normal</option><option>Alta</option></select></label>
 <div className="sa-row"><Button variant="secondary" onClick={()=>setDraft(item.suggestion)}>Usar resposta sugerida</Button>
 <Button onClick={()=>{setStatuses(statuses.map((status,i)=>i===index?"Transferência simulada":status));setNotice("Transferência registrada apenas na simulação.");}}>Simular transferência</Button></div>
 <div className="sa-form"><label>Rascunho de resposta<textarea value={draft} onChange={e=>setDraft(e.target.value)} maxLength={500}/></label><p role="status">{notice}</p></div></section></>;
}
const stages=["Lead","Negociação","Proposta"];
const tasks=["Revisar a solicitação","Agendar retorno","Conferir a proposta ilustrativa"];
const pipeline=sampleDeals.map(deal=>[stages[deal.stage],deal.title,tasks[deal.stage]] as const);
export function Sales({view}:{view?:string}={}){
 const [done,setDone]=useState<string[]>([]);
 const records=view==="leads"?pipeline.slice(0,1):view==="opportunities"?pipeline.slice(1):view==="proposals"?pipeline.slice(2):pipeline;
 const titles:Record<string,string>={leads:"Leads",opportunities:"Oportunidades",proposals:"Propostas",activities:"Atividades comerciais"};
 return <><h1>{view?titles[view]:"Vendas"}</h1><p>Funil fictício · {records.length} registros de exemplo.</p><div className="sa-grid">{records.map(([stage,title,task])=><section className="sa-card" key={stage}><h2>{stage}</h2><p>{title}</p><label className="checkbox"><input type="checkbox" checked={done.includes(task)} onChange={e=>setDone(e.target.checked?[...done,task]:done.filter(value=>value!==task))}/>{task}</label></section>)}</div><p role="status">{done.length===1?"1 acompanhamento concluído":`${done.length} acompanhamentos concluídos`} nesta sessão.</p></>;
}
export function Administration({view}:{view?:string}={}){
 const [result,setResult]=useState("");
 const titles:Record<string,string>={tasks:"Tarefas",documents:"Documentos",requests:"Solicitações",processes:"Processos"};
 return <><h1>{view?titles[view]:"Administração"}</h1><p>Organize tarefas e experimente uma classificação local usando exemplos.</p>
 {view!=="documents"&&<section className="sa-card"><h2>Checklist de aprovação</h2>{["Registrar a solicitação","Conferir os documentos","Revisar o prazo","Simular a aprovação"].map(task=><label className="checkbox" key={task}><input type="checkbox"/>{task}</label>)}</section>}
 {(!view||view==="documents"||view==="requests")&&<form className="sa-card sa-form" onSubmit={e=>{
  e.preventDefault();
  try{setResult("Categoria sugerida: "+classifyDocument(String(new FormData(e.currentTarget).get("title")??"")));}
  catch{setResult("Informe um título fictício para classificar.");}
 }}>
 <h2>Classificação de documentos</h2><Field name="title" help="Use um título fictício. A simulação não recebe arquivos." label="Título do documento" required maxLength={120}/><Button type="submit">Simular classificação</Button><p role="status">{result}</p></form>}</>;
}
