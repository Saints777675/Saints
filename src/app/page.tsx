import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ArrowUpRight, ChevronDown, CirclePlay, GitBranch, Headphones, Layers3, ListChecks, Sparkles, TrendingUp } from "lucide-react";
import { brand } from "@/config/brand";
import { navigation, plans, questions, segments } from "@/config/landing";
import { Signature } from "@/components/layout/Signature";
import { AccessProvider, NoticeButton } from "@/components/marketing/Access";
import { SiteHeader } from "@/components/marketing/SiteHeader";
import { PlatformPreview } from "@/components/marketing/PlatformPreview";
import { CookieControls } from "@/features/public/CookieControls";
import { policyLinks } from "@/features/public/policies";
import { canIndex, siteOrigin } from "@/config/site";
import { authEnabled } from "@/lib/auth";
import "@/styles/landing.css";

const features = [
  ["Saints AI","Veja como um resumo reúne os retornos que precisam de atenção.",Sparkles],
  ["CRM inteligente","Acompanhe o histórico de cada contato e a próxima conversa.",Layers3],
  ["Automações","Explore modelos para triagem, lembretes e acompanhamento.",GitBranch],
  ["Atendimento","Organize conversas abertas e identifique quem aguarda resposta.",Headphones],
  ["Vendas","Veja em que etapa está cada oportunidade comercial.",TrendingUp],
  ["Processos administrativos","Reúna solicitações, responsáveis e prazos de revisão.",ListChecks],
] as const;
const steps = ["Crie sua conta","Configure seu espaço","Escolha suas ferramentas","Organize seu negócio","Explore as automações"];
export function generateMetadata() {
  const origin = siteOrigin();
  return {
    robots:{index:canIndex(),follow:canIndex()},
    alternates:origin?{canonical:origin}:undefined,
    openGraph:{title:brand.name+" · "+brand.promise,description:"Explore atendimento, CRM, vendas e automações.", ...(origin?{url:origin}:{})},
  };
}

export default function Home(){
  const [first,second] = brand.promise.split(". ");
  return <div id="inicio" className="landing"><AccessProvider enabled={authEnabled()}>
    <a className="skip" href="#conteudo">Ir para o conteúdo</a><SiteHeader/>
    <main id="conteudo">
      <section className="orbit-hero" aria-labelledby="promise">
        <div className="orbit-grid" aria-hidden="true"/>
        <div className="hero-copy"><h1 id="promise">{first}.<br/>{second}</h1>
        <p>Atendimento, vendas, CRM e automações inteligentes em uma única plataforma.</p>
        <div className="hero-actions"><NoticeButton notice="signup" className="button primary">Começar gratuitamente <ArrowRight size={16}/></NoticeButton>
        <a href="#plataforma" className="button secondary"><CirclePlay size={16}/>Explorar demonstração</a></div></div>
        <div className="orbit-stage"><picture>
          <source media="(max-width: 560px), (max-width: 820px) and (max-resolution: 1.5dppx)" srcSet="/graphics/orbita-mobile.webp"/>
          <Image src="/graphics/orbita.webp" alt="" width={1000} height={667} unoptimized loading="eager" fetchPriority="high"/>
        </picture></div>
      </section>
      <section id="plataforma" tabIndex={-1} className="wrap marketing-block"><div className="section-lead"><div><span className="overline">Plataforma</span><h2>Menos tarefas.<br/>Mais possibilidades.</h2></div>
        <p>Do primeiro contato ao próximo retorno, acompanhe o trabalho da equipe em um só lugar. Explore as quatro vistas da demonstração.</p></div><PlatformPreview/><Link prefetch={false} className="button secondary demo-entry" href="/demo">Abrir workspace de demonstração <ArrowUpRight size={16}/></Link></section>
      <section id="recursos" tabIndex={-1} className="wrap marketing-block"><h2>Recursos da plataforma</h2><div className="feature-list">{features.map(([name,detail,Icon],i)=><article key={name} id={i===0?"saints-ai":undefined} tabIndex={i===0?-1:undefined}><Icon size={22} strokeWidth={1.5}/><h3>{name}</h3><p>{detail}</p></article>)}</div></section>
      <section id="como-funciona" tabIndex={-1} className="wrap marketing-block"><div className="section-lead"><h2>Como funciona</h2><p>O percurso previsto para quando as contas estiverem disponíveis.</p></div><ol className="step-list">{steps.map((s,i)=><li key={s}><span>{String(i+1).padStart(2,"0")}</span>{s}</li>)}</ol></section>
      <section id="solucoes" tabIndex={-1} className="wrap marketing-block split-block"><div><span className="overline">Soluções</span><h2>A Saints no<br/>seu negócio.</h2></div><div className="accordion">{segments.map(([name,description])=><details key={name} name="segmentos"><summary>{name}<ChevronDown size={17}/></summary><p>{description}</p></details>)}</div></section>
      <section id="planos" tabIndex={-1} className="wrap marketing-block"><div className="section-lead"><h2>Planos</h2><p>Prévia das opções de assinatura. Valores ilustrativos, sujeitos a validação. A contratação ainda está em preparação.</p></div>
        <div className="plan-list">{plans.map(([name,price,description])=><article key={name}><h3>{name}</h3><strong>{price}</strong>{price.startsWith("R$") && <small>/mês</small>}<p>{description}</p></article>)}</div><Link prefetch={false} className="button secondary demo-entry" href="/pricing">Comparar planos <ArrowUpRight size={16}/></Link></section>
      <section id="duvidas" className="wrap marketing-block split-block"><h2>Perguntas<br/>frequentes.</h2><div className="accordion">{questions.map(([q,a])=><details key={q}><summary>{q}<ChevronDown size={17}/></summary><p>{a}</p></details>)}</div></section>
      <section className="final-cta"><h2>Seu próximo passo começa aqui.</h2><NoticeButton notice="signup" className="button primary">Começar gratuitamente <ArrowRight size={16}/></NoticeButton></section>
    </main>
    <footer className="site-footer"><div className="wrap footer-columns"><div><a href="#inicio" aria-label="Saints, voltar ao início"><Signature/></a></div>
      <div><h3>Plataforma</h3>{navigation.map(([name,href])=><Link prefetch={false} key={href} href={href}>{name}</Link>)}</div>
      <div><h3>Institucional</h3><NoticeButton notice="contact">Contato</NoticeButton><NoticeButton notice="status">Status dos recursos</NoticeButton><Link prefetch={false} href="/help">Ajuda</Link><Link prefetch={false} href="/design-system">Design System <ArrowUpRight size={13}/></Link></div>
      <div><h3>Políticas</h3>{policyLinks.map(({href,title})=><Link prefetch={false} key={href} href={href}>{title}</Link>)}<CookieControls/></div></div></footer>
  <CookieControls banner/>
  </AccessProvider></div>;
}
