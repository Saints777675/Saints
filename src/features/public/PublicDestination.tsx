import Link from "next/link";
import { firstBudgetSteps,navigation,questions } from "@/config/landing";
import { businessExamples } from "@/config/segments";
import { SegmentCards } from "@/components/marketing/SegmentCards";
import { canIndex,siteOrigin } from "@/config/site";
import { PublicFrame } from "@/components/layout/PublicFrame";
import { SiteHeader } from "@/components/marketing/SiteHeader";
import "@/styles/landing.css";

const features = [
  ["Saints IA","Tire dúvidas sobre a Saints e prepare propostas para revisar.","assistant","saints-ai"],
  ["Orçamentos","Organize seus pedidos, revise as etapas e acompanhe os retornos.","crm","crm"],
  ["Automações","Gatilhos e ações avaliados em uma simulação.","automations","automacoes"],
  ["Atendimento","Conversas fictícias e encaminhamento simulado.","support","atendimento"],
  ["Vendas","Funil comercial e atividades de exemplo.","sales","vendas"],
  ["Administração","Organização de tarefas e processos fictícios.","administration","administracao"],
] as const;

export function publicMetadata(path:string,title:string,description:string){
  const origin = siteOrigin();
  const index = canIndex();
  return {title:title+" · Saints",description,robots:{index,follow:index},alternates:origin?{canonical:origin+"/"+path}:undefined};
}

export function PublicDestination({page,title,description}:{page:"platform"|"solutions"|"features"|"how-it-works"|"help";title:string;description:string}){
  return <div id="inicio" className="landing">
      <SiteHeader/>
      <PublicFrame title={title}>
        <p>{description}</p>
        {page==="platform" && <div className="sa-links"><Link href="/app" prefetch={false}>Abrir meu espaço</Link></div>}
        {page==="solutions" && <>
          <SegmentCards/>
          <div className="accordion">{businessExamples.map(([name,detail])=><details key={name}><summary>{name}</summary><p>{detail}</p></details>)}</div>
        </>}
        {page==="features" && <div>{features.map(([name,detail,route,id])=><article className="sa-card" key={route} id={id}><h2>{name}</h2><p>{detail}</p><div className="sa-links"><Link href={"/app/"+route} prefetch={false}>Abrir {name}</Link></div></article>)}</div>}
        {page==="how-it-works" && <><div className="hero-actions"><Link href="/register" prefetch={false} className="button primary">Criar conta</Link><Link href="/login" prefetch={false} className="button secondary">Entrar</Link></div>
          <ol>{firstBudgetSteps.map(([heading,detail,route])=><li className="sa-card" key={route}><h2>{heading}</h2><p>{detail}</p></li>)}</ol></>}
        {page==="help" && <div className="accordion">{questions.map(([question,answer])=><details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div>}
        <nav aria-label="Páginas públicas" className="sa-links">{navigation.map(([label,url])=><Link prefetch={false} key={url} href={url}>{label}</Link>)}</nav>
      </PublicFrame>
  </div>;
}
