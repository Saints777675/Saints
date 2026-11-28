import Link from "next/link";
import { demoUsage,planCatalog } from "@/config/plans";
export function PlanComparison({workspace=false,demo=false}:{workspace?:boolean;demo?:boolean}){
 return <><p>Valores mensais ilustrativos. A contratação está em preparação.</p>
 {workspace && <section className="sa-card"><h2>Plano e consumo demonstrativos</h2><p>{demoUsage.plan} · {demoUsage.used} de {demoUsage.limit} simulações no cenário inicial.</p><div className="sa-links"><Link prefetch={false} href={(demo?"/demo":"/app")+"/plans/compare"}>Comparar opções de upgrade</Link></div></section>}
 <section className="sa-card sa-table" id="comparacao" tabIndex={0} aria-label="Comparação dos planos"><h2>Comparação de planos</h2>
 <table><thead><tr><th scope="col">Plano</th><th scope="col">Preço ilustrativo</th><th scope="col">Recursos previstos</th></tr></thead>
 <tbody>{planCatalog.map(({id,name,price,capacity,description})=><tr key={id}><th scope="row">{name}</th><td>{price}</td><td>{capacity}<br/><small>{description}</small></td></tr>)}</tbody></table></section></>;
}
