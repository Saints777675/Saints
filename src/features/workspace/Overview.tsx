import Link from "next/link";
import { Activity, ArrowUpRight } from "lucide-react";
import type {ReactNode} from "react";
export function Overview({base,displayName,children}:{base:string;displayName?:string;children?:ReactNode}){
 return <><h1>{displayName?`Olá, ${displayName.split(" ")[0]}.`:"Visão geral"}</h1>
 <p>Acompanhe o trabalho da sua equipe e explore os módulos da Saints.</p>
 {children}
 {base==="/demo"&&<div className="sa-grid sa-metrics">{[["Conversas de exemplo",12],["Oportunidades fictícias",8],["Fluxos ilustrativos",3]].map(([label,value])=><div className="sa-card" key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>}
 <div className="sa-card"><h2>Primeiros passos</h2><div className="sa-links">
 {([["Criar CRM","crm"],["Conversar com Saints AI","assistant"],["Simular automação","automations"],["Explorar atendimento","support"],["Organizar vendas","sales"]] as const).map(([title,path])=><Link prefetch={false} key={path} href={base+"/"+path}>{title} <ArrowUpRight size={14}/></Link>)}</div></div>
 {base==="/demo"&&<div className="sa-card"><h2><Activity size={18}/> Atividade recente</h2><ul className="sa-list"><li>Pedido de orçamento · Atendimento</li><li>Proposta de manutenção · Vendas</li><li>Retorno agendado · CRM</li></ul></div>}</>;
}
