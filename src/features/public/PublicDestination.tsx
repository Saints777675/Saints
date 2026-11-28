import Link from "next/link";
import { navigation,questions,segments } from "@/config/landing";
import { canIndex,siteOrigin } from "@/config/site";
import { PublicFrame } from "@/components/layout/PublicFrame";
import { PlatformPreview } from "@/components/marketing/PlatformPreview";
import { SiteHeader } from "@/components/marketing/SiteHeader";
import { AccessProvider } from "@/components/marketing/Access";
import { authEnabled } from "@/lib/auth";
import "@/styles/landing.css";

const features = [
  ["Saints AI","Perguntas e respostas com base de conhecimento local.","assistant","saints-ai"],
  ["CRM inteligente","Templates, contatos de exemplo e funil editável.","crm","crm"],
  ["Automações","Gatilhos e ações avaliados em uma simulação.","automations","automacoes"],
  ["Atendimento","Conversas fictícias e encaminhamento simulado.","support","atendimento"],
  ["Vendas","Funil comercial e atividades de exemplo.","sales","vendas"],
  ["Administração","Organização de tarefas e processos fictícios.","administration","administracao"],
] as const;
const steps = [
  ["Explore a demonstração","Abra os módulos e use exemplos fictícios para conhecer os fluxos.","/demo"],
  ["Confirme sua conta","No ambiente habilitado, confirme o endereço de e-mail após o cadastro.","/register"],
  ["Configure seu workspace","Defina nome, perfil, segmento e objetivo da sua organização.","/onboarding"],
  ["Monte um CRM","Selecione um modelo e revise os campos e as etapas antes de confirmar.","/demo/crm"],
] as const;

export function publicMetadata(path:string,title:string,description:string){
  const origin = siteOrigin();
  const index = canIndex();
  return {title:title+" · Saints",description,robots:{index,follow:index},alternates:origin?{canonical:origin+"/"+path}:undefined};
}

export function PublicDestination({page,title,description}:{page:"platform"|"solutions"|"features"|"how-it-works"|"help";title:string;description:string}){
  return <div id="inicio" className="landing">
    <AccessProvider enabled={authEnabled()}>
      <SiteHeader/>
      <PublicFrame title={title}>
        <p>{description}</p>
        {page==="platform" && <section className="sa-card"><h2>Prévia da plataforma</h2><PlatformPreview/><div className="sa-links"><Link href="/demo" prefetch={false}>Abrir demonstração completa</Link></div></section>}
        {page==="solutions" && <div className="accordion">{segments.map(([name,detail])=><details key={name}><summary>{name}</summary><p>{detail}</p></details>)}</div>}
        {page==="features" && <div>{features.map(([name,detail,route,id])=><article className="sa-card" key={route} id={id}><h2>{name}</h2><p>{detail}</p><div className="sa-links"><Link href={"/demo/"+route} prefetch={false}>Experimentar {name}</Link></div></article>)}</div>}
        {page==="how-it-works" && <ol>{steps.map(([heading,detail,route])=><li className="sa-card" key={route}><h2>{heading}</h2><p>{detail}</p><div className="sa-links"><Link href={route} prefetch={false}>{heading}</Link></div></li>)}</ol>}
        {page==="help" && <div className="accordion">{questions.map(([question,answer])=><details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div>}
        <nav aria-label="Páginas públicas" className="sa-links">{navigation.map(([label,url])=><Link prefetch={false} key={url} href={url}>{label}</Link>)}</nav>
      </PublicFrame>
    </AccessProvider>
  </div>;
}
