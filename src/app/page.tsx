import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ChevronDown } from "lucide-react";
import { brand } from "@/config/brand";
import { openStudioAccessEnabled } from "@/config/environment";
import { automotiveSegment } from "@/config/segments";
import {
  automotiveHomeSteps,
  automotiveStudioHighlights,
  budgetPromise,
  questions,
} from "@/config/landing";
import { MarketingFrame } from "@/components/marketing/MarketingFrame";
import { SegmentCards } from "@/components/marketing/SegmentCards";
import { canIndex, siteOrigin } from "@/config/site";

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
  const openAccess = openStudioAccessEnabled();
  return <MarketingFrame>
    <section className="landing-hero" aria-labelledby="promise">
      <div className="hero-grid" aria-hidden="true"/>
      <div className="hero-copy">
        <h1 id="promise">{first}.<br/>{second}</h1>
        <p>{budgetPromise}</p>
        <div className="hero-actions">
          {openAccess ? <>
            <Link prefetch={false} href="/app" className="button primary">Abrir painel <ArrowRight size={16} aria-hidden="true"/></Link>
            <Link prefetch={false} href={automotiveSegment.href} className="button secondary">Conhecer Estética Automotiva</Link>
          </> : <>
            <Link prefetch={false} href="/register" className="button primary">Criar conta <ArrowRight size={16} aria-hidden="true"/></Link>
            <Link prefetch={false} href="/login" className="button secondary">Entrar</Link>
          </>}
        </div>
      </div>
      <div className="hero-art">
        <picture>
          <source media="(max-width: 560px), (max-width: 820px) and (max-resolution: 1.5dppx)" srcSet="/graphics/saints-cromo-mobile.webp"/>
          <Image src="/graphics/saints-cromo.webp" alt="" width={960} height={754} unoptimized loading="eager" fetchPriority="high"/>
        </picture>
      </div>
    </section>

    <section id="solucoes" tabIndex={-1} className="wrap marketing-block" aria-labelledby="segment-title">
      <div className="section-lead" data-scroll-reveal="">
        <div>
          <span className="overline">Versão lançada</span>
          <h2 id="segment-title">Soluções por segmento</h2>
        </div>
        <p>{openAccess
          ? "A versão da Saints para Estética Automotiva já está publicada com acesso livre ao painel. Conheça tudo o que ela oferece ou abra o painel agora mesmo."
          : "A versão da Saints para Estética Automotiva já está publicada. Conheça tudo o que ela oferece, crie sua conta ou entre para começar a usar no seu estúdio."}</p>
      </div>
      <SegmentCards openAccess={openAccess}/>
    </section>

    <section id="como-funciona" tabIndex={-1} className="wrap marketing-block" aria-labelledby="how-it-works-title">
      <div className="section-lead" data-scroll-reveal="">
        <div>
          <span className="overline">Estética Automotiva</span>
          <h2 id="how-it-works-title">Como funciona na estética automotiva</h2>
        </div>
        <p>Do primeiro orçamento no WhatsApp até o agendamento por box, a entrega no pátio e o retorno de manutenção.</p>
      </div>
      <ol className="step-list">
        {automotiveHomeSteps.map(([title, detail], index) => <li key={title} data-scroll-reveal="">
          <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
          <h3>{title}</h3>
          <p>{detail}</p>
        </li>)}
      </ol>
    </section>

    <section id="no-seu-negocio" tabIndex={-1} className="wrap marketing-block split-block" aria-labelledby="studio-business-title">
      <div data-scroll-reveal="">
        <span className="overline">Rotina do estúdio</span>
        <h2 id="studio-business-title">A Saints no seu negócio de estética automotiva.</h2>
        <p>Cada etapa foi desenhada para os serviços técnicos, tempos de box e recorrência de manutenção do seu estúdio.</p>
      </div>
      <div className="accordion">
        {automotiveStudioHighlights.map(([name, description]) => <details key={name} name="rotinas-estetica" data-scroll-reveal="">
          <summary>{name}<ChevronDown size={17} aria-hidden="true"/></summary>
          <p>{description}</p>
        </details>)}
      </div>
    </section>

    <section id="duvidas" className="wrap marketing-block split-block" aria-labelledby="faq-title">
      <h2 id="faq-title" data-scroll-reveal="">Perguntas<br/>frequentes.</h2>
      <div className="accordion">
        {questions.map(([q, a]) => <details key={q} data-scroll-reveal=""><summary>{q}<ChevronDown size={17} aria-hidden="true"/></summary><p>{a}</p></details>)}
      </div>
    </section>

    <section className="final-cta" aria-labelledby="next-step">
      <div data-scroll-reveal="">
        <h2 id="next-step">Seu próximo passo começa aqui.</h2>
        <p>{openAccess
          ? "Abra o painel da Saints Estética Automotiva agora mesmo, sem precisar fazer login."
          : "Crie sua conta ou faça login para abrir o painel da Saints Estética Automotiva."}</p>
        <div className="hero-actions">
          {openAccess ? <>
            <Link prefetch={false} href="/app" className="button primary">Abrir painel <ArrowRight size={16} aria-hidden="true"/></Link>
            <Link prefetch={false} href={automotiveSegment.href} className="button secondary">Conhecer Estética Automotiva</Link>
          </> : <>
            <Link prefetch={false} href="/register" className="button primary">Criar conta <ArrowRight size={16} aria-hidden="true"/></Link>
            <Link prefetch={false} href="/login" className="button secondary">Entrar</Link>
          </>}
        </div>
      </div>
    </section>
  </MarketingFrame>;
}
