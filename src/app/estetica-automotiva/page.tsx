import type { Metadata } from "next";
import { ArrowUpRight } from "lucide-react";
import { MarketingFrame } from "@/components/marketing/MarketingFrame";
import { brand } from "@/config/brand";
import { automotiveSegment } from "@/config/segments";
import { canIndex, siteOrigin } from "@/config/site";

const title = `${brand.name} para ${automotiveSegment.name}`;
const description = "Envie o orçamento pelo WhatsApp, receba a aprovação pelo celular e agende o serviço por box.";
const pilotMessage = `Olá! Vi a página ${title} e quero participar do piloto.`;
const whatsappUrl = `https://wa.me/${brand.pilotWhatsApp}?text=${encodeURIComponent(pilotMessage)}`;

const steps = [
  ["Envie o orçamento", "Monte o orçamento e compartilhe o link individual pelo WhatsApp."],
  ["Receba a decisão pelo celular", "O cliente pode aprovar ou recusar pelo link, sem criar conta."],
  ["Reserve o box", "Agende o serviço por box e registre manualmente a tarefa de retorno para manutenção."],
] as const;

export function generateMetadata(): Metadata {
  const origin = siteOrigin();
  const index = canIndex();
  return {
    title,
    description,
    robots: {index, follow: index},
    alternates: origin ? {canonical: origin + automotiveSegment.href} : undefined,
  };
}

export default function AutomotivePage() {
  return <MarketingFrame>
    <section className="landing-hero segment-hero" aria-labelledby="automotive-title">
      <div className="hero-grid" aria-hidden="true"/>
      <div className="hero-copy">
        <span className="overline">Piloto para estúdios de estética automotiva</span>
        <h1 id="automotive-title">{title}</h1>
        <p>{description}</p>
        <div className="hero-actions">
          <a className="button primary" href={whatsappUrl}>
            Quero participar do piloto <ArrowUpRight size={16} aria-hidden="true"/>
          </a>
        </div>
        <p className="segment-note">Funcionalidades apresentadas como parte do piloto em desenvolvimento.</p>
      </div>
    </section>
    <section className="wrap marketing-block" aria-labelledby="automotive-workflow">
      <h2 id="automotive-workflow">Do orçamento ao retorno</h2>
      <ol className="step-list budget-example">{steps.map(([name, detail], index) =>
        <li key={name}><span aria-hidden="true">{index + 1}</span><h3>{name}</h3><p>{detail}</p></li>
      )}</ol>
    </section>
    <section className="wrap marketing-block" aria-labelledby="automotive-demo">
      <h2 id="automotive-demo">Demonstração do piloto</h2>
      <div className="preview segment-demo">
        <div className="preview-bar">Capturas em preparação</div>
        <p>As telas do orçamento, da decisão do cliente e da agenda por box serão mostradas aqui.</p>
      </div>
    </section>
  </MarketingFrame>;
}
