import Link from "next/link";
import { Activity } from "lucide-react";
import type {ReactNode} from "react";
<<<<<<< HEAD
export function Overview({base,displayName,children,indicators,primaryAction,support}:{base:string;displayName?:string;children?:ReactNode;indicators?:readonly {label:string;value:number|null;href:string}[];primaryAction?:ReactNode;support?:{href:string;alerts:number}}){
 return <><h1>{displayName?`Olá, ${displayName.split(" ")[0]}.`:"Visão geral"}</h1>
 <p>{base==="/demo"?"Acompanhe o trabalho da sua equipe e explore os módulos da Saints.":"Acompanhe seus pedidos de orçamento e veja com quem falar hoje."}</p>
 {indicators&&<div className="sa-grid sa-metrics" role="group" aria-label="Resumo de hoje">
  {indicators.map(({label,value,href})=><Link className="sa-card essential-metric" href={href} prefetch={false} key={label}>
    <span>{label}</span>{value===null?<span className="workspace-metric-unavailable">Indisponível</span>:<strong>{value}</strong>}
  </Link>)}
  {primaryAction}
 </div>}
 {support && <div className="sa-actions">
  <Link className="button secondary sa-compact-action" href={support.href} prefetch={false}>Atendimento
   {support.alerts > 0 && ` · ${support.alerts === 1 ? "1 conversa para assumir" : `${support.alerts} conversas para assumir`}`}
  </Link>
=======
export function Overview({base,displayName,children,indicators}:{base:string;displayName?:string;children?:ReactNode;indicators?:readonly {label:string;value:number|null;href:string}[]}){
 return <><h1>{displayName?`Olá, ${displayName.split(" ")[0]}.`:"Visão geral"}</h1>
 <p>{base==="/demo"?"Acompanhe o trabalho da sua equipe e explore os módulos da Saints.":"Acompanhe seus pedidos de orçamento e veja com quem falar hoje."}</p>
 {indicators&&<div className="sa-grid sa-metrics" aria-label="Indicadores de hoje">
  {indicators.map(({label,value,href})=><Link className="sa-card essential-metric" href={href} prefetch={false} key={label}><span>{label}</span><strong>{value??"—"}</strong>{value===null&&<span className="sr-only">Indicador indisponível</span>}</Link>)}
>>>>>>> 71727aca6a0933c66e0afa33964c0a2e57b3e398
 </div>}
 {children}
 {base==="/demo"&&<div className="sa-grid sa-metrics">{[["Conversas de exemplo",12],["Oportunidades fictícias",8],["Fluxos ilustrativos",3]].map(([label,value])=><div className="sa-card" key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>}
 {base==="/demo"&&<section className="sa-card" aria-labelledby="getting-started-heading"><h2 id="getting-started-heading">Primeiros passos</h2><div className="sa-actions">
 {([["Criar CRM","crm"],["Conversar com Saints IA","assistant"],["Simular automação","automations"],["Explorar atendimento","support"],["Organizar vendas","sales"]] as const).map(([title,path])=><Link className="button secondary sa-compact-action" prefetch={false} key={path} href={base+"/"+path}>{title}</Link>)}</div></section>}
 {base==="/demo"&&<div className="sa-card"><h2><Activity size={18}/> Atividade recente</h2><ul className="sa-list"><li>Pedido de orçamento · Atendimento</li><li>Proposta de manutenção · Vendas</li><li>Retorno agendado · CRM</li></ul></div>}</>;
}
