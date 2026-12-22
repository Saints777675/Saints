import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Plus } from "lucide-react";
import { MarketingFrame } from "@/components/marketing/MarketingFrame";
import { HomePhoneShowcase } from "@/components/marketing/HomePhoneShowcase";
import { brand } from "@/config/brand";
import { automotiveSegment } from "@/config/segments";
import { canIndex, siteOrigin } from "@/config/site";

const title = `${brand.name} para ${automotiveSegment.name}`;
const description = "Envie orçamentos pelo WhatsApp, organize a agenda por box e acompanhe cada veículo até a entrega.";
const message = "Olá! Conheci a Saints para Estética Automotiva e quero saber como ela pode ajudar meu estúdio.";
const whatsappUrl = `https://wa.me/${brand.pilotWhatsApp}?text=${encodeURIComponent(message)}`;

const steps = [
  ["Envie o orçamento", "Cadastre o cliente e o veículo, monte o orçamento e compartilhe o link pelo WhatsApp. O cliente aprova ou recusa pelo celular, sem criar conta."],
  ["Reserve o box", "Organize os horários por box e consulte a agenda do dia ou da semana, inclusive para serviços de vários dias."],
  ["Acompanhe a entrega e o retorno", "Veja em que etapa cada veículo está e registre a próxima manutenção na entrega."],
] as const;

const questions = [
  ["Preciso de conta para experimentar?", "Você pode abrir o painel de demonstração sem cadastro e explorar os recursos com dados fictícios."],
  ["Meu cliente precisa de conta para aprovar o orçamento?", "O cliente abre o link individual no celular e aprova ou recusa o orçamento sem criar conta."],
  ["Como funciona a agenda para serviços de vários dias?", "Você pode reservar o mesmo box por vários dias. A agenda sinaliza conflitos de horário no período da reserva."],
  ["Como as mensagens são enviadas pelo WhatsApp?", "A Saints prepara a mensagem. Você revisa o texto no WhatsApp e decide quando enviar."],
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
  return <MarketingFrame automotive>
    <section className="landing-hero segment-hero" aria-labelledby="automotive-title">
      <div className="hero-grid" aria-hidden="true"/>
      <div className="hero-copy">
        <h1 id="automotive-title">{title}</h1>
        <p>{description}</p>
        <div className="hero-actions">
          <Link prefetch={false} className="button primary button-sheen" href="/app">
            Entrar no painel <ArrowRight size={16} aria-hidden="true"/>
          </Link>
        </div>
      </div>
    </section>

    <HomePhoneShowcase/>

    <section id="como-funciona" className="wrap marketing-block" aria-labelledby="automotive-workflow">
      <h2 id="automotive-workflow">Como funciona</h2>
      <ol className="step-list" role="list">
        {steps.map(([name, detail]) => <li key={name}>
          <h3>{name}</h3>
          <p>{detail}</p>
        </li>)}
      </ol>
      <p>Consulte a agenda com a Saints IA e tenha à mão o link do Google Maps para pedir avaliações.</p>
    </section>

    <section id="duvidas" className="wrap marketing-block split-block" aria-labelledby="automotive-faq">
      <h2 id="automotive-faq">Perguntas frequentes</h2>
      <div className="accordion accordion--luminous">
        {questions.map(([question, answer]) => <details key={question}>
          <summary>{question}<span className="faq-icon" aria-hidden="true"><Plus size={16}/></span></summary>
          <p>{answer}</p>
        </details>)}
      </div>
    </section>

    <section className="final-cta" aria-labelledby="studio-start">
      <div className="final-cta-inner">
        <h2 id="studio-start">Comece a organizar seu estúdio</h2>
        <div className="hero-actions">
          <Link prefetch={false} className="button primary button-sheen" href="/app">
            Entrar no painel <ArrowRight size={16} aria-hidden="true"/>
          </Link>
          <a className="button secondary" href={whatsappUrl} target="_blank" rel="noopener noreferrer">
            Falar sobre meu estúdio <ArrowUpRight size={16} aria-hidden="true"/>
          </a>
        </div>
      </div>
    </section>
  </MarketingFrame>;
}
