import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ArrowUpRight, ChevronDown, GitBranch, Headphones, Layers3, ListChecks, Sparkles, TrendingUp } from "lucide-react";
import { brand } from "@/config/brand";
import { budgetExample, budgetPromise, firstBudgetSteps, navigation, questions, segments } from "@/config/landing";
import { Signature } from "@/components/layout/Signature";
import { AccessProvider, NoticeButton } from "@/components/marketing/Access";
import { SiteHeader } from "@/components/marketing/SiteHeader";
import { CookieControls } from "@/features/public/CookieControls";
import { policyLinks } from "@/features/public/policies";
import { canIndex, siteOrigin } from "@/config/site";
import "@/styles/landing.css";

const features = [
  ["Saints IA","Prepare um rascunho de proposta a partir de um pedido de orçamento.",Sparkles],
  ["Orçamentos","Acompanhe o histórico de cada contato e a próxima conversa.",Layers3],
  ["Automações","Em breve. Configure lembretes e acompanhamentos para seus pedidos.",GitBranch],
  ["Atendimento","Em breve. Reúna conversas com clientes e acompanhe quem aguarda retorno.",Headphones],
  ["Vendas","Veja em que etapa está cada oportunidade comercial.",TrendingUp],
  ["Documentos comerciais","Prepare propostas, consulte versões e exporte em PDF.",ListChecks],
] as const;
export function generateMetadata() {
  const origin = siteOrigin();
  return {
    robots:{index:canIndex(),follow:canIndex()},
    alternates:origin?{canonical:origin}:undefined,
    openGraph:{title:brand.name+" · "+brand.promise,description:budgetPromise, ...(origin?{url:origin}:{})},
  };
}

export default function Home(){
  const [first,second] = brand.promise.split(". ");
  return <div id="inicio" className="landing"><AccessProvider>
    <a className="skip" href="#conteudo">Ir para o conteúdo</a><SiteHeader/>
    <main id="conteudo">
      <section className="landing-hero" aria-labelledby="promise">
        <div className="hero-grid" aria-hidden="true"/>
        <div className="hero-copy"><h1 id="promise">{first}.<br/>{second}</h1>
        <p>{budgetPromise}</p>
        <div className="hero-actions"><Link prefetch={false} href="/register" className="button primary">Criar conta <ArrowRight size={16}/></Link>
        <Link prefetch={false} href="/login" className="button secondary">Entrar</Link></div></div>
        <div className="hero-art"><picture>
          <source media="(max-width: 560px), (max-width: 820px) and (max-resolution: 1.5dppx)" srcSet="/graphics/saints-cromo-mobile.webp"/>
          <Image src="/graphics/saints-cromo.webp" alt="" width={960} height={754} unoptimized loading="eager" fetchPriority="high"/>
        </picture></div>
      </section>
      <section id="plataforma" tabIndex={-1} className="wrap marketing-block"><div className="section-lead" data-scroll-reveal=""><div><span className="overline">Exemplo ilustrativo</span><h2>Do pedido à proposta</h2></div>
        <p>Veja como quem presta serviços pode acompanhar um orçamento na Saints.</p></div>
        <ol className="step-list budget-example">{budgetExample.map(([title, detail])=><li key={title} data-scroll-reveal=""><strong>{title}</strong><p>{detail}</p></li>)}</ol><Link className="button secondary" prefetch={false} href="/register">Criar conta <ArrowRight size={16}/></Link></section>
      <section id="recursos" tabIndex={-1} className="wrap marketing-block"><h2 data-scroll-reveal="">Recursos da plataforma</h2><div className="feature-list">{features.map(([name,detail,Icon],i)=><article key={name} id={i===0?"saints-ai":undefined} tabIndex={i===0?-1:undefined} data-scroll-reveal=""><Icon size={22} strokeWidth={1.5}/><h3>{name}</h3><p>{detail}</p></article>)}</div></section>
      <section id="como-funciona" tabIndex={-1} className="wrap marketing-block"><div className="section-lead" data-scroll-reveal=""><h2>Como funciona</h2><p>Comece com um pedido que você já precisa acompanhar.</p></div><ol className="step-list">{firstBudgetSteps.map(([step],i)=><li key={step} data-scroll-reveal=""><span>{String(i+1).padStart(2,"0")}</span>{step}</li>)}</ol></section>
      <section id="solucoes" tabIndex={-1} className="wrap marketing-block split-block"><div data-scroll-reveal=""><span className="overline">Soluções</span><h2>A Saints no<br/>seu negócio.</h2></div><div className="accordion">{segments.map(([name,description])=><details key={name} name="segmentos" data-scroll-reveal=""><summary>{name}<ChevronDown size={17}/></summary><p>{description}</p></details>)}</div></section>
      <section id="duvidas" className="wrap marketing-block split-block"><h2 data-scroll-reveal="">Perguntas<br/>frequentes.</h2><div className="accordion">{questions.map(([q,a])=><details key={q} data-scroll-reveal=""><summary>{q}<ChevronDown size={17}/></summary><p>{a}</p></details>)}</div></section>
      <section className="final-cta"><div data-scroll-reveal=""><h2>Seu próximo passo começa aqui.</h2><Link prefetch={false} href="/register" className="button primary">Criar conta <ArrowRight size={16}/></Link></div></section>
    </main>
    <footer className="site-footer"><div className="wrap footer-columns"><div><a href="#inicio" aria-label="Saints, voltar ao início"><Signature chromeMark/></a></div>
      <div><h3>Plataforma</h3>{navigation.map(([name,href])=><Link prefetch={false} key={href} href={href}>{name}</Link>)}</div>
      <div><h3>Institucional</h3><NoticeButton notice="contact">Contato</NoticeButton><NoticeButton notice="status">Status dos recursos</NoticeButton><Link prefetch={false} href="/help">Ajuda</Link><Link prefetch={false} href="/design-system">Design System <ArrowUpRight size={13}/></Link></div>
      <div><h3>Políticas</h3>{policyLinks.map(({href,title})=><Link prefetch={false} key={href} href={href}>{title}</Link>)}<CookieControls/></div></div></footer>
  <CookieControls banner/>
  </AccessProvider></div>;
}
