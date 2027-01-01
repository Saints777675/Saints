import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  CalendarDays,
  ClipboardList,
  Gauge,
  Settings,
  Users,
} from "lucide-react";
import { MarketingFrame } from "@/components/marketing/MarketingFrame";
import { HomeOrbitalScenes } from "@/components/marketing/HomeOrbitalScenes";
import { HomePhoneShowcase } from "@/components/marketing/HomePhoneShowcase";
import { StudioBentoShowcase } from "@/components/marketing/StudioBentoShowcase";
import { brand } from "@/config/brand";
import { automotiveSegment } from "@/config/segments";
import { canIndex, isDemoMode, siteOrigin } from "@/config/site";

const title = `${brand.name} para ${automotiveSegment.name}`;
const description =
  "Orçamentos, boxes e retornos em um só lugar — com a Saints IA agilizando horários e mensagens.";
const message = "Olá! Conheci a Saints para Estética Automotiva e quero saber como ela pode ajudar meu estúdio.";
const whatsappUrl = `https://wa.me/${brand.pilotWhatsApp}?text=${encodeURIComponent(message)}`;

const problems = [
  ["Orçamentos organizados", "Envie o link pelo WhatsApp e acompanhe a decisão do cliente."],
  ["Agenda sem sobreposição", "Reserve cada box e evite conflitos de horário."],
  ["Controle do pátio e dos retornos", "Acompanhe cada veículo até a entrega e deixe a Saints IA lembrar retornos e orçamentos sem resposta."],
] as const;

const modules = [
  [
    "Hoje",
    "Resumo do pátio por box, com etapas da chegada até a entrega e próxima manutenção.",
    Gauge,
  ],
  [
    "Agenda por box",
    "Visão Dia e Semana com bloqueios, remarcação e proteção contra horários sobrepostos.",
    CalendarDays,
  ],
  [
    "Orçamentos",
    "Monte orçamentos por veículo e envie o link para aprovação pelo celular, sem login.",
    ClipboardList,
  ],
  [
    "Clientes e retornos",
    "Histórico por placa, última manutenção e lista de retorno com rascunho no WhatsApp.",
    Users,
  ],
  [
    "Saints IA",
    "Encontra horários livres, aponta orçamentos parados, cria prévias de fotos/vídeos e prepara mensagens no WhatsApp — sempre com sua confirmação.",
    Bot,
  ],
  [
    "Configurações",
    "Cadastre serviços, preços base, boxes e membros da equipe do estúdio.",
    Settings,
  ],
] as const;

export function generateMetadata(): Metadata {
  const origin = siteOrigin();
  const index = canIndex();
  return {
    title,
    description,
    robots: { index, follow: index },
    alternates: origin ? { canonical: origin + automotiveSegment.href } : undefined,
  };
}

export default function AutomotivePage() {
  const demoMode = isDemoMode();
  return <MarketingFrame automotive demoMode={demoMode}>
    <section className="landing-hero segment-hero" aria-labelledby="automotive-title">
      <div className="hero-grid" aria-hidden="true"/>
      <div className="hero-copy">
        <h1 id="automotive-title">{title}</h1>
        <p>{description}</p>
        <div className="hero-actions">
          {demoMode ? (
            <Link prefetch={false} className="button primary button-sheen" href="/app">
              Entrar <ArrowRight size={16} aria-hidden="true"/>
            </Link>
          ) : (
            <>
              <Link prefetch={false} className="button primary button-sheen" href="/register">
                Criar conta <ArrowRight size={16} aria-hidden="true"/>
              </Link>
              <Link prefetch={false} className="button secondary" href="/login">
                Entrar
              </Link>
            </>
          )}
          <a className="button secondary" href={whatsappUrl} target="_blank" rel="noopener noreferrer">
            Falar sobre meu estúdio <ArrowUpRight size={16} aria-hidden="true"/>
          </a>
        </div>
      </div>
    </section>

    <section className="wrap marketing-block" aria-labelledby="automotive-what-is">
      <div className="section-lead" data-scroll-reveal="">
        <div>
          <span className="overline overline-pill"><span className="overline-dot" aria-hidden="true"/>O que é</span>
          <h2 id="automotive-what-is">A plataforma operacional da Saints para estúdios automotivos</h2>
        </div>
        <p>Um único painel com <strong>IA no dia a dia</strong>: menos trabalho manual, respostas rápidas e tudo sob seu controle.</p>
      </div>
      <StudioBentoShowcase/>
    </section>

    <HomePhoneShowcase variant="card" demoMode={demoMode}/>

    <section className="wrap marketing-block" aria-labelledby="automotive-problems">
      <div className="section-lead">
        <div>
          <h2 id="automotive-problems">O que a Saints resolve no seu estúdio</h2>
        </div>
      </div>
      <div className="feature-list">
        {problems.map(([name, detail]) => <article key={name}>
          <h3>{name}</h3>
          <p>{detail}</p>
        </article>)}
      </div>
    </section>

    <section id="recursos-do-estudio" className="wrap marketing-block" aria-labelledby="automotive-features">
      <div className="section-lead">
        <div>
          <h2 id="automotive-features">Tudo o que você encontra no painel</h2>
        </div>
        <p>Módulos conectados para acompanhar toda a rotina do estúdio.</p>
      </div>
      <div className="feature-list">
        {modules.map(([name, detail, Icon]) => <article key={name}>
          <Icon size={22} strokeWidth={1.5} aria-hidden="true"/>
          <h3>{name}</h3>
          <p>{detail}</p>
        </article>)}
      </div>
    </section>

    <HomeOrbitalScenes demoMode={demoMode}/>

    <section className="final-cta" aria-labelledby="studio-start">
      <div>
        <h2 id="studio-start">Comece a organizar seu estúdio</h2>
        <p>{demoMode
          ? "O painel da Saints Estética Automotiva está com acesso totalmente livre. Clique em Entrar e teste Hoje, Agenda, Orçamentos, Clientes e a Saints IA em poucos cliques."
          : "Crie sua conta para cadastrar seu estúdio ou entre com seu acesso para abrir o painel da Saints Estética Automotiva com a Saints IA."}</p>
        <div className="hero-actions">
          {demoMode ? (
            <Link prefetch={false} className="button primary button-sheen" href="/app">Entrar <ArrowRight size={16} aria-hidden="true"/></Link>
          ) : (
            <>
              <Link prefetch={false} className="button primary button-sheen" href="/register">Criar conta <ArrowRight size={16} aria-hidden="true"/></Link>
              <Link prefetch={false} className="button secondary" href="/login">Entrar</Link>
            </>
          )}
          <a className="button secondary" href={whatsappUrl} target="_blank" rel="noopener noreferrer">
            Falar sobre meu estúdio <ArrowUpRight size={16} aria-hidden="true"/>
          </a>
        </div>
      </div>
    </section>
  </MarketingFrame>;
}
