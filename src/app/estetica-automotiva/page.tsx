import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { MarketingFrame } from "@/components/marketing/MarketingFrame";
import { brand } from "@/config/brand";
import { automotiveSegment } from "@/config/segments";
import { canIndex, siteOrigin } from "@/config/site";

const title = `${brand.name} para ${automotiveSegment.name}`;
const description = "Organize orçamentos, agenda por box e manutenção em um só painel para seu estúdio de estética automotiva.";
const message = "Olá! Conheci a Saints para Estética Automotiva e quero saber como ela pode ajudar meu estúdio.";
const whatsappUrl = `https://wa.me/${brand.pilotWhatsApp}?text=${encodeURIComponent(message)}`;

const steps = [
  ["Envie o orçamento", "Monte o orçamento e compartilhe o link individual pelo WhatsApp."],
  ["Receba a decisão pelo celular", "O cliente pode aprovar ou recusar pelo link, sem criar conta."],
  ["Reserve o box", "Veja os horários livres na agenda do dia e da semana, reserve o box e confirme o atendimento."],
  ["Acompanhe até a entrega", "Registre a chegada, o início da execução, o serviço pronto e a entrega do veículo."],
  ["Planeje o retorno", "Informe a próxima manutenção na entrega. O painel inclui o cliente na lista para contato manual."],
] as const;

const problems = [
  ["Orçamentos espalhados em conversas", "Cadastre o cliente e os veículos uma vez. Monte orçamentos com serviços, quantidades e valores e acompanhe o status de cada proposta."],
  ["Confirmações sem registro", "Compartilhe um link individual pelo WhatsApp. A aprovação ou recusa fica registrada com data e hora no orçamento."],
  ["Choques de horário entre serviços", "Organize o trabalho por box e veja quais horários estão ocupados, inclusive quando um serviço dura mais de um dia."],
  ["Manutenções esquecidas após a entrega", "Consulte o último serviço de cada veículo e organize a lista de clientes que precisam de retorno."],
] as const;

export function generateMetadata(): Metadata {
  const origin = siteOrigin();
  const index = canIndex();
  return {
    title,
    description,
    robots: {index, follow: index},
    alternates: origin ? {canonical: origin} : undefined,
  };
}

export default function AutomotivePage() {
  return <MarketingFrame>
    <section className="landing-hero segment-hero" aria-labelledby="automotive-title">
      <div className="hero-grid" aria-hidden="true"/>
      <div className="hero-copy">
        <h1 id="automotive-title">{title}</h1>
        <p>{description}</p>
        <div className="hero-actions">
          <a className="button primary" href={whatsappUrl}>
            Falar sobre meu estúdio <ArrowUpRight size={16} aria-hidden="true"/>
          </a>
        </div>
      </div>
    </section>
    <section className="wrap marketing-block" aria-labelledby="automotive-problems">
      <h2 id="automotive-problems">O que a Saints resolve no seu estúdio</h2>
      <div className="feature-list">{problems.map(([name,detail])=><article key={name}>
        <h3>{name}</h3><p>{detail}</p>
      </article>)}</div>
    </section>
    <section className="wrap marketing-block" aria-labelledby="automotive-workflow">
      <h2 id="automotive-workflow">Do orçamento ao retorno</h2>
      <ol className="step-list budget-example">{steps.map(([name, detail], index) =>
        <li key={name}><span aria-hidden="true">{index + 1}</span><h3>{name}</h3><p>{detail}</p></li>
      )}</ol>
    </section>
    <section className="wrap marketing-block" aria-labelledby="studio-team">
      <h2 id="studio-team">Cada pessoa tem acesso ao que precisa</h2>
      <p>O dono organiza serviços, preços, boxes e permissões. A recepção usa o mesmo painel para operar a agenda, os orçamentos e os atendimentos do dia.</p>
    </section>
    <section className="final-cta" aria-labelledby="studio-start"><div>
      <h2 id="studio-start">Comece a organizar seu estúdio</h2>
      <p>Crie uma conta para cadastrar seu estúdio ou entre com seu acesso para abrir o painel.</p>
      <div className="hero-actions">
        <Link prefetch={false} className="button primary" href="/register">Criar conta</Link>
        <Link prefetch={false} className="button secondary" href="/login">Entrar no painel</Link>
      </div>
    </div>
    </section>
  </MarketingFrame>;
}
