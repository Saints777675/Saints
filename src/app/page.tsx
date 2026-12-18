import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ChevronDown, GitBranch, Headphones, Layers3, ListChecks, Sparkles, TrendingUp } from "lucide-react";
import { brand } from "@/config/brand";
import { budgetExample, budgetPromise, firstBudgetSteps, questions } from "@/config/landing";
import { businessExamples } from "@/config/segments";
import { MarketingFrame } from "@/components/marketing/MarketingFrame";
import { SegmentCards } from "@/components/marketing/SegmentCards";
import { canIndex, siteOrigin } from "@/config/site";

const features = [
  ["Saints IA","Prepare um rascunho de proposta a partir de um pedido de orçamento.",Sparkles],
  ["Orçamentos","Acompanhe o histórico de cada contato e a próxima conversa.",Layers3],
  ["Automações","Explore modelos para triagem, lembretes e acompanhamento.",GitBranch],
  ["Atendimento","Organize conversas abertas e identifique quem aguarda resposta.",Headphones],
  ["Vendas","Veja em que etapa está cada oportunidade comercial.",TrendingUp],
  ["Processos administrativos","Reúna solicitações, responsáveis e prazos de revisão.",ListChecks],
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
  return <MarketingFrame>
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
      <section id="solucoes" tabIndex={-1} className="wrap marketing-block" aria-labelledby="segment-title">
        <h2 id="segment-title">Soluções por segmento</h2>
        <SegmentCards/>
        <div className="split-block segment-examples">
          <h3>A Saints no seu negócio</h3>
          <div className="accordion">{businessExamples.map(([name,description])=>
            <details key={name} name="segmentos" data-scroll-reveal=""><summary>{name}<ChevronDown size={17}/></summary><p>{description}</p></details>
          )}</div>
        </div>
      </section>
      <section id="duvidas" className="wrap marketing-block split-block"><h2 data-scroll-reveal="">Perguntas<br/>frequentes.</h2><div className="accordion">{questions.map(([q,a])=><details key={q} data-scroll-reveal=""><summary>{q}<ChevronDown size={17}/></summary><p>{a}</p></details>)}</div></section>
      <section className="final-cta"><div data-scroll-reveal=""><h2>Seu próximo passo começa aqui.</h2><Link prefetch={false} href="/register" className="button primary">Criar conta <ArrowRight size={16}/></Link></div></section>
  </MarketingFrame>;
}
