import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Plus } from "lucide-react";
import { brand } from "@/config/brand";
import { automotiveSegment } from "@/config/segments";
import {
  automotiveHomeSteps,
  automotiveStudioHighlights,
  budgetPromise,
  questions,
} from "@/config/landing";
import { KineticStudioWall } from "@/components/marketing/KineticStudioWall";
import { MarketingFrame } from "@/components/marketing/MarketingFrame";
import { SegmentCards } from "@/components/marketing/SegmentCards";
import { StudioBentoShowcase } from "@/components/marketing/StudioBentoShowcase";
import { canIndex, siteOrigin } from "@/config/site";

const studioTicker = [
  "Polimento Técnico",
  "Vitrificação 9H",
  "PPF Frontal",
  "Agenda por Box",
  "Orçamentos no WhatsApp",
  "Aprovação no Celular",
  "Link Google Maps",
  "Saints IA Operacional",
] as const;

export function generateMetadata() {
  const origin = siteOrigin();
  return {
    robots: { index: canIndex(), follow: canIndex() },
    alternates: origin ? { canonical: origin } : undefined,
    openGraph: { title: brand.name + " · " + brand.promise, description: budgetPromise, ...(origin ? { url: origin } : {}) },
  };
}

export default function Home() {
  const [first, second] = brand.promise.split(". ");
  return <MarketingFrame home>
    <section className="landing-hero" aria-labelledby="promise">
      <div className="hero-glow" aria-hidden="true"/>

      <div className="hero-copy">
        <h1 id="promise">{first}.<br/>{second}</h1>
        <p>{budgetPromise}</p>
        <div className="hero-actions">
          <Link prefetch={false} href="/app" className="button primary button-sheen">Entrar <ArrowRight size={16} aria-hidden="true"/></Link>
          <Link prefetch={false} href={automotiveSegment.href} className="button secondary">Conhecer Estética Automotiva</Link>
        </div>
      </div>

      <div className="hero-art">
        <picture>
          <source media="(max-width: 560px), (max-width: 820px) and (max-resolution: 1.5dppx)" srcSet="/graphics/saints-cromo-mobile.webp"/>
          <Image src="/graphics/saints-cromo.webp" alt="" width={960} height={754} unoptimized loading="eager" fetchPriority="high"/>
        </picture>
      </div>
    </section>

    <div className="studio-marquee" aria-hidden="true">
      <div className="studio-marquee-track">
        {[...studioTicker, ...studioTicker].map((item, idx) => (
          <span key={`${item}-${idx}`} className="studio-marquee-item">
            <span className="studio-marquee-sep"/>{item}
          </span>
        ))}
      </div>
    </div>

    <section id="solucoes" tabIndex={-1} className="wrap marketing-block" aria-labelledby="segment-title">
      <div className="section-lead" data-scroll-reveal="">
        <div>
          <h2 id="segment-title">Soluções por segmento</h2>
        </div>
        <p>Escolha um box e veja como acompanhar o serviço de cada veículo.</p>
      </div>
      <SegmentCards/>
      <p className="studio-demo-label">Demonstração com dados fictícios</p>
      <StudioBentoShowcase/>
    </section>

    <section id="como-funciona" tabIndex={-1} className="wrap marketing-block" aria-labelledby="how-it-works-title">
      <div className="section-lead" data-scroll-reveal="">
        <div>
          <h2 id="how-it-works-title">Como funciona na estética automotiva</h2>
        </div>
        <p>Do primeiro orçamento no WhatsApp até o agendamento por box, a entrega no pátio e o retorno de manutenção.</p>
      </div>
      <ol className="step-list">
        {automotiveHomeSteps.map(([title, detail]) => <li key={title} data-spotlight="" data-scroll-reveal="">
          <h3>{title}</h3>
          <p>{detail}</p>
        </li>)}
      </ol>
    </section>

    <section id="no-seu-negocio" tabIndex={-1} className="wrap marketing-block studio-kinetic-section" aria-labelledby="studio-business-title">
      <div className="studio-kinetic-top">
        <div className="studio-kinetic-copy" data-scroll-reveal="">
          <h2 id="studio-business-title">A Saints no seu negócio de estética automotiva.</h2>
          <p>Cada etapa foi desenhada para os serviços técnicos, tempos de box e recorrência de manutenção do seu estúdio.</p>
        </div>
        <KineticStudioWall/>
      </div>
      <div className="accordion accordion--studio">
        {automotiveStudioHighlights.map(([name, description]) => <details key={name} name="rotinas-estetica" data-scroll-reveal="">
          <summary><span>{name}</span><span className="faq-icon" aria-hidden="true"><Plus size={15}/></span></summary>
          <p>{description}</p>
        </details>)}
      </div>
    </section>

    <section id="duvidas" className="wrap marketing-block split-block" aria-labelledby="faq-title">
      <div data-scroll-reveal="">
        <h2 id="faq-title">Perguntas<br/>frequentes.</h2>
        <p className="faq-lead">Respostas diretas sobre a operação do seu estúdio na Saints.</p>
      </div>
      <div className="accordion accordion--luminous">
        {questions.map(([q, a], index) => <details key={q} open={index === 0 ? true : undefined} data-scroll-reveal="">
          <summary><span>{q}</span><span className="faq-icon" aria-hidden="true"><Plus size={15}/></span></summary>
          <p>{a}</p>
        </details>)}
      </div>
    </section>

    <section className="final-cta" aria-labelledby="next-step" data-spotlight="">
      <div className="final-cta-glow" aria-hidden="true"/>
      <div className="final-cta-inner" data-scroll-reveal="">
        <h2 id="next-step">Seu próximo passo começa aqui.</h2>
        <p>Abra o painel e veja os serviços de hoje.</p>
        <div className="hero-actions">
          <Link prefetch={false} href="/app" className="button primary button-sheen">Entrar <ArrowRight size={16} aria-hidden="true"/></Link>
          <Link prefetch={false} href={automotiveSegment.href} className="button secondary">Conhecer Estética Automotiva</Link>
        </div>
      </div>
    </section>
  </MarketingFrame>;
}
