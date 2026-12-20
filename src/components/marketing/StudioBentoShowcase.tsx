"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, CalendarDays, CheckCircle2, MapPin, MessageCircle, ShieldCheck } from "lucide-react";

const boxDemos = [
  {
    id: "box-1",
    box: "Box 1 · Polimento",
    vehicle: "BMW 320i · ABC-4D21",
    status: "Em execução · 09:00–13:00",
    detail: "Polimento Técnico + Vitrificação 9H",
  },
  {
    id: "box-2",
    box: "Box 2 · PPF",
    vehicle: "Porsche Macan · XYZ-9K88",
    status: "Serviço de 2 dias · Dia 1/2",
    detail: "PPF Frontal Completo · Bloqueio ativo",
  },
  {
    id: "box-3",
    box: "Box 3 · Lavagem",
    vehicle: "Jeep Compass · MNO-7P33",
    status: "Pronto para entrega",
    detail: "Lavagem Detalhada + Higienização",
  },
] as const;

const channelDemos = {
  whatsapp: {
    label: "Abrir orçamentos",
    hint: "Link individual pronto · Cliente aprova no celular sem criar conta",
  },
  maps: {
    label: "Configurar Google Maps",
    hint: "Convite de avaliação gerado pelo endereço salvo do estúdio",
  },
} as const;

export function StudioBentoShowcase() {
  const [selectedBox, setSelectedBox] = useState<(typeof boxDemos)[number]["id"]>("box-1");
  const [channel, setChannel] = useState<keyof typeof channelDemos>("whatsapp");
  const currentBox = boxDemos.find(item => item.id === selectedBox) ?? boxDemos[0];
  const currentChannel = channelDemos[channel];

  return (
    <div className="bento-grid" role="group" aria-label="Demonstração interativa dos módulos do estúdio">
      {/* Card 1: Agenda por Box (fluted metallic surface) */}
      <article className="bento-card bento-card--fluted" data-spotlight="" data-scroll-reveal="">
        <div className="bento-card-head">
          <span className="bento-kicker"><CalendarDays size={13} aria-hidden="true"/> Agenda por box</span>
          <h3>Sem choques de horário nos boxes</h3>
        </div>
        <div className="bento-boxes" role="group" aria-label="Selecionar box">
          {boxDemos.map(item => (
            <button
              key={item.id}
              type="button"
              aria-pressed={selectedBox === item.id}
              className="bento-box-pill"
              onClick={() => setSelectedBox(item.id)}

            >
              <span>{item.box}</span>
              <small>{item.vehicle.split(" · ")[0]}</small>
            </button>
          ))}
        </div>
        <div className="bento-live-strip" aria-live="polite">
          <div>
            <strong>{currentBox.vehicle}</strong>
            <p>{currentBox.detail}</p>
          </div>
          <span className="bento-status-tag">{currentBox.status}</span>
        </div>
      </article>

      {/* Card 2: Orçamento e aprovação no celular (glowing curve + floating pills) */}
      <article className="bento-card bento-card--curve" data-spotlight="" data-scroll-reveal="">
        <div className="bento-card-head">
          <span className="bento-kicker"><CheckCircle2 size={13} aria-hidden="true"/> Orçamento pelo WhatsApp</span>
          <h3>Aprovação pelo celular</h3>
        </div>
        <div className="bento-curve-stage" aria-hidden="true">
          <div className="bento-curve-metric">
            <span>Orçamento #1042</span>
            <strong>R$ 5.400,00</strong>
          </div>
          <svg className="bento-sparkline" viewBox="0 0 280 96" fill="none">
            <defs>
              <linearGradient id="saintsCurveStroke" x1="0" y1="0" x2="280" y2="0" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="rgba(255,255,255,0.18)"/>
                <stop offset="55%" stopColor="#FFFFFF"/>
                <stop offset="100%" stopColor="rgba(255,255,255,0.28)"/>
              </linearGradient>
              <linearGradient id="saintsCurveFill" x1="0" y1="0" x2="0" y2="96" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="rgba(255,255,255,0.22)"/>
                <stop offset="100%" stopColor="rgba(255,255,255,0)"/>
              </linearGradient>
            </defs>
            <path d="M8 78 C54 74, 72 46, 118 52 C158 56, 178 22, 224 26 C248 28, 260 18, 274 14 L274 96 L8 96 Z" fill="url(#saintsCurveFill)"/>
            <path d="M8 78 C54 74, 72 46, 118 52 C158 56, 178 22, 224 26 C248 28, 260 18, 274 14" stroke="url(#saintsCurveStroke)" strokeWidth="2.2" strokeLinecap="round"/>
            <circle cx="224" cy="26" r="4.5" fill="#FFFFFF"/>
            <circle cx="224" cy="26" r="10" fill="rgba(255,255,255,0.18)"/>
          </svg>
          <span className="bento-float-badge bento-float-badge--left">Sem criar conta</span>
          <span className="bento-float-badge bento-float-badge--right">Aprovado no celular</span>
        </div>
      </article>

      {/* Card 3: WhatsApp + Google Maps em 1 clique */}
      <article className="bento-card bento-card--fluted bento-card--center" data-spotlight="" data-scroll-reveal="">
        <h3>WhatsApp e Google Maps em um clique</h3>
        <div className="bento-channel-switch" role="group" aria-label="Alternar ação rápida">
          <button
            type="button"
            className={channel === "whatsapp" ? "is-active" : undefined}
            aria-pressed={channel === "whatsapp"}
            onClick={() => setChannel("whatsapp")}
          >
            <MessageCircle size={14} aria-hidden="true"/> WhatsApp
          </button>
          <button
            type="button"
            className={channel === "maps" ? "is-active" : undefined}
            aria-pressed={channel === "maps"}
            onClick={() => setChannel("maps")}
          >
            <MapPin size={14} aria-hidden="true"/> Google Maps
          </button>
        </div>
        <div className="bento-center-stage">
          <Link prefetch={false} href={channel === "maps" ? "/app/settings/workspace" : "/app/sales/proposals"} className="bento-action-pill">
            <span>{currentChannel.label}</span>
            <ArrowUpRight size={15} aria-hidden="true"/>
          </Link>
          <p className="bento-center-caption">{currentChannel.hint}</p>
        </div>
      </article>

      {/* Card 4: Etapas do pátio em cascata luminosa (tilted white/silver cards) */}
      <article className="bento-card bento-card--stack" data-spotlight="" data-scroll-reveal="">
        <div className="bento-card-head">
          <span className="bento-kicker"><ShieldCheck size={13} aria-hidden="true"/> Rotina do pátio</span>
          <h3>Da chegada ao retorno programado</h3>
        </div>
        <ol className="bento-fan-stack" aria-label="Etapas do pátio" tabIndex={0}>
          <li className="bento-fan-card">
            <span className="bento-fan-step">01</span>
            <div>
              <strong>Chegada no box</strong>
              <small>Horário e escopo registrados</small>
            </div>
            <span className="bento-fan-meta">09:05</span>
          </li>
          <li className="bento-fan-card">
            <span className="bento-fan-step">02</span>
            <div>
              <strong>Em execução · Vitrificação 9H</strong>
              <small>Box 1 · BMW 320i</small>
            </div>
            <span className="bento-fan-meta">Ativo</span>
          </li>
          <li className="bento-fan-card">
            <span className="bento-fan-step">03</span>
            <div>
              <strong>Pronto · Retorno agendado</strong>
              <small>Manutenção na lista manual</small>
            </div>
            <span className="bento-fan-meta">6 meses</span>
          </li>
        </ol>
      </article>
    </div>
  );
}
