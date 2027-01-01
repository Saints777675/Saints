"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Settings } from "lucide-react";

const SERVICE_OPTIONS = [
  { id: "polimento", label: "Polimento Técnico", price: "R$ 1.850" },
  { id: "vitrificacao", label: "Vitrificação", price: "R$ 2.900" },
  { id: "ppf", label: "PPF Frontal", price: "R$ 5.400" },
  { id: "lavagem", label: "Lavagem Detalhada", price: "R$ 420" },
] as const;

type GlobeDot = {
  key: string;
  cx: string;
  cy: string;
  r: string;
  opacity: string;
  bright: boolean;
};

const GLOBE_DOTS: readonly GlobeDot[] = (() => {
  const dots: GlobeDot[] = [];
  const radius = 76;
  const tilt = 0.34;
  const cosTilt = Math.cos(tilt);
  const sinTilt = Math.sin(tilt);
  const latRings = 11;

  for (let latIdx = 1; latIdx < latRings; latIdx++) {
    const phi = -Math.PI / 2 + (latIdx / latRings) * Math.PI;
    const ringRadius = Math.cos(phi);
    const y0 = Math.sin(phi);
    const lonCount = Math.max(8, Math.round(26 * ringRadius));

    for (let lonIdx = 0; lonIdx < lonCount; lonIdx++) {
      const theta = (lonIdx / lonCount) * Math.PI * 2;
      const x = ringRadius * Math.sin(theta);
      const z0 = ringRadius * Math.cos(theta);
      const y = y0 * cosTilt - z0 * sinTilt;
      const z = y0 * sinTilt + z0 * cosTilt;

      if (z < -0.28) continue;

      const depth = (z + 0.28) / 1.28;
      const cx = (100 + x * radius).toFixed(2);
      const cy = (100 + y * radius).toFixed(2);
      const r = (0.72 + depth * 1.08).toFixed(2);
      const opacity = (0.14 + depth * 0.78).toFixed(2);

      dots.push({
        key: `${latIdx}-${lonIdx}`,
        cx,
        cy,
        r,
        opacity,
        bright: depth > 0.62,
      });
    }
  }
  return dots;
})();

const PERSPECTIVE_MERIDIANS = [-520, -390, -270, -165, -75, 0, 75, 165, 270, 390, 520] as const;
const PERSPECTIVE_PARALLELS = [18, 38, 63, 94, 132, 178, 232] as const;

function formatElapsedTime(seconds: number): string {
  const hrs = String(Math.floor(seconds / 3600)).padStart(2, "0");
  const mins = String(Math.floor((seconds % 3600) / 60)).padStart(2, "0");
  const secs = String(seconds % 60).padStart(2, "0");
  return `${hrs}:${mins}:${secs}`;
}

function PerspectiveGrid({
  className = "home-perspective-grid",
  uid,
  approved = false,
}: {
  className?: string;
  uid: string;
  approved?: boolean;
}) {
  const maskId = `home-grid-mask-${uid}`;
  const glowId = `home-grid-glow-${uid}`;
  const lineStroke = approved ? "rgba(255, 255, 255, 0.24)" : "rgba(255, 255, 255, 0.14)";
  const horizonStroke = approved ? "rgba(220, 225, 235, 0.42)" : "rgba(255, 255, 255, 0.2)";

  return (
    <svg
      className={className}
      viewBox="0 0 1200 260"
      preserveAspectRatio="none"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id={glowId} cx="50%" cy="6%" r="65%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity={approved ? "0.95" : "0.75"} />
          <stop offset="58%" stopColor="#DCE1EB" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </radialGradient>
        <mask id={maskId}>
          <rect width="1200" height="260" fill={`url(#${glowId})`} />
        </mask>
      </defs>

      <g mask={`url(#${maskId})`}>
        <line x1="80" y1="8" x2="1120" y2="8" stroke={horizonStroke} strokeWidth="1.2" />
        {PERSPECTIVE_MERIDIANS.map((offset) => (
          <line
            key={offset}
            x1={600 + offset * 0.18}
            y1={8}
            x2={600 + offset * 1.38}
            y2={260}
            stroke={lineStroke}
            strokeWidth="1"
          />
        ))}
        {PERSPECTIVE_PARALLELS.map((y) => (
          <line
            key={y}
            x1="0"
            y1={y}
            x2="1200"
            y2={y}
            stroke={lineStroke}
            strokeWidth="1"
          />
        ))}
      </g>
    </svg>
  );
}

function PhoneDottedGlobe({ uid, approved }: { uid: string; approved: boolean }) {
  const rimId = `home-phone-globe-rim-${uid}`;
  const coreId = `home-phone-globe-core-${uid}`;

  return (
    <svg
      className="home-phone-globe"
      viewBox="0 0 200 200"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id={coreId} cx="50%" cy="34%" r="58%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity={approved ? "0.24" : "0.12"} />
          <stop offset="55%" stopColor="#DCE1EB" stopOpacity={approved ? "0.1" : "0.04"} />
          <stop offset="100%" stopColor="rgba(143, 150, 164, 0)" />
        </radialGradient>
        <linearGradient id={rimId} x1="42" y1="24" x2="158" y2="176" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity={approved ? "0.9" : "0.56"} />
          <stop offset="50%" stopColor="#DCE1EB" stopOpacity="0.24" />
          <stop offset="100%" stopColor="rgba(143, 150, 164, 0.12)" />
        </linearGradient>
      </defs>

      <circle cx="100" cy="100" r="78" fill={`url(#${coreId})`} stroke={`url(#${rimId})`} strokeWidth="1" />
      <path
        d="M 35 72 A 72 72 0 0 1 165 72"
        stroke="#FFFFFF"
        strokeOpacity={approved ? "0.62" : "0.32"}
        strokeWidth="1.1"
        strokeLinecap="round"
      />
      {GLOBE_DOTS.map((dot) => (
        <circle
          key={dot.key}
          cx={dot.cx}
          cy={dot.cy}
          r={dot.r}
          fill={dot.bright ? "#FFFFFF" : "#DCE1EB"}
          fillOpacity={dot.opacity}
        />
      ))}
    </svg>
  );
}

export function HomePhoneShowcase({ variant = "card", demoMode = false }: { variant?: "card" | "peek"; demoMode?: boolean }) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [selectedService, setSelectedService] = useState<string>("polimento");
  const [selectedBox, setSelectedBox] = useState<number>(1);
  const currentService = SERVICE_OPTIONS.find((s) => s.id === selectedService) ?? SERVICE_OPTIONS[0];
  const isCompleted = step >= 3;

  if (variant === "peek") {
    return (
      <div className="home-closing-phone-stage" aria-hidden="true">
        <PerspectiveGrid className="home-perspective-grid home-perspective-grid--closing" uid="peek" approved />
        <div className="home-phone-frame home-phone-frame--peek" data-approved="true">
          <div className="home-phone-topbar">
            <Settings size={14} />
            <span>SAINTS</span>
            <CheckCircle2 size={14} />
          </div>
          <div className="home-phone-vehicle-pill">BMW 320i · ABC-4D21</div>
          <PhoneDottedGlobe uid="peek" approved />
          <div className="home-phone-ring-btn" data-decorative="true">
            <Check size={20} strokeWidth={2.2} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <section className="wrap home-phone-scene" aria-labelledby="home-phone-heading">
      <div
        className="home-phone-card"
        data-approved={isCompleted ? "true" : "false"}
        data-spotlight=""
        data-scroll-reveal=""
      >
        <div className="home-starfield" aria-hidden="true" />
        <PerspectiveGrid className="home-perspective-grid" uid="card" approved={isCompleted} />

        <div className="home-phone-copy">
          <h2 id="home-phone-heading" className="home-phone-headline">
            <span>Rápido.</span>
            <span>Organizado.</span>
            <span>No celular.</span>
          </h2>
          <p>
            Envie o link individual pelo WhatsApp do estúdio e receba a decisão formal do cliente no celular com data e
            hora gravadas, pronto para reservar o box.
          </p>
          <div className="home-phone-cta-row">
            <Link prefetch={false} href={demoMode ? "/app" : "/login"} className="button primary button-sheen home-pill-cta">
              Entrar <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="home-phone-device-wrap">
          <div className="home-phone-frame home-phone-frame--interactive" data-approved={isCompleted ? "true" : "false"}>
            <div className="home-phone-topbar" aria-hidden="true">
              <Settings size={14} />
              <span>SAINTS</span>
              <span className="home-phone-step-badge">{step === 4 ? "✓" : `${step}/3`}</span>
            </div>
            <div className="home-phone-vehicle-pill">BMW 320i · ABC-4D21</div>

            <div className="home-phone-viewport home-phone-viewport--3steps">
              {/* Etapa 1: Escolha do serviço */}
              <div
                className={
                  step === 1
                    ? "home-phone-screen is-active"
                    : "home-phone-screen is-exiting"
                }
                aria-hidden={step !== 1}
              >
                <div className="home-phone-services" aria-live="polite">
                  <strong>Escolha o serviço</strong>
                  <div className="home-phone-service-list" role="radiogroup" aria-label="Serviços disponíveis">
                    {SERVICE_OPTIONS.map((service) => {
                      const active = selectedService === service.id;
                      return (
                        <button
                          key={service.id}
                          type="button"
                          role="radio"
                          tabIndex={step === 1 ? 0 : -1}
                          aria-checked={active}
                          className={active ? "home-phone-service-item is-selected" : "home-phone-service-item"}
                          onClick={() => {
                            setSelectedService(service.id);
                            setStep(2);
                          }}
                        >
                          <span>{service.label}</span>
                          <small>{service.price}</small>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Etapa 2: Escolha do box */}
              <div
                className={
                  step === 2
                    ? "home-phone-screen is-active"
                    : step > 2
                      ? "home-phone-screen is-exiting"
                      : "home-phone-screen is-entering"
                }
                aria-hidden={step !== 2}
              >
                <div className="home-phone-services" aria-live="polite">
                  <strong>Escolha o box</strong>
                  <p className="home-phone-step-subtitle">
                    Serviço: {currentService.label}
                  </p>
                  <div className="home-phone-box-list" role="radiogroup" aria-label="Boxes disponíveis">
                    {[1, 2, 3].map((box) => {
                      const active = selectedBox === box;
                      return (
                        <button
                          key={box}
                          type="button"
                          role="radio"
                          tabIndex={step === 2 ? 0 : -1}
                          aria-checked={active}
                          className={active ? "home-phone-box-choice is-selected" : "home-phone-box-choice"}
                          onClick={() => {
                            setSelectedBox(box);
                            setStep(3);
                          }}
                        >
                          <span>Box {box}</span>
                          <small>Disponível</small>
                        </button>
                      );
                    })}
                  </div>
                  <div className="home-phone-actions">
                    <button
                      type="button"
                      tabIndex={step === 2 ? 0 : -1}
                      className="home-phone-action-btn"
                      onClick={() => setStep(1)}
                    >
                      <ArrowLeft size={14} aria-hidden="true" />
                      Voltar
                    </button>
                  </div>
                </div>
              </div>

              {/* Etapa 3: Resumo do orçamento */}
              <div
                className={
                  step === 3
                    ? "home-phone-screen is-active"
                    : step > 3
                      ? "home-phone-screen is-exiting"
                      : "home-phone-screen is-entering"
                }
                aria-hidden={step !== 3}
              >
                <div className="home-phone-services" aria-live="polite">
                  <strong>Resumo do orçamento</strong>
                  <dl className="home-phone-summary-card">
                    <div>
                      <dt>Carro</dt>
                      <dd>BMW 320i</dd>
                    </div>
                    <div>
                      <dt>Placa</dt>
                      <dd>ABC-4D21</dd>
                    </div>
                    <div>
                      <dt>Serviço</dt>
                      <dd>{currentService.label}</dd>
                    </div>
                    <div>
                      <dt>Box</dt>
                      <dd>Box {selectedBox}</dd>
                    </div>
                    <div className="is-total">
                      <dt>Valor</dt>
                      <dd>{currentService.price}</dd>
                    </div>
                  </dl>
                  <div className="home-phone-actions">
                    <button
                      type="button"
                      tabIndex={step === 3 ? 0 : -1}
                      className="home-phone-action-btn"
                      onClick={() => setStep(2)}
                    >
                      <ArrowLeft size={14} aria-hidden="true" />
                      Voltar
                    </button>
                    <button
                      type="button"
                      tabIndex={step === 3 ? 0 : -1}
                      className="home-phone-action-btn is-primary"
                      onClick={() => setStep(4)}
                    >
                      <Check size={14} aria-hidden="true" />
                      Confirmar
                    </button>
                  </div>
                </div>
              </div>

              {/* Etapa 4: Orçamento confirmado */}
              <div
                className={
                  step === 4
                    ? "home-phone-screen is-active"
                    : "home-phone-screen is-entering"
                }
                aria-hidden={step !== 4}
              >
                <div className="home-phone-confirmed" aria-live="polite">
                  <span className="home-phone-confirmed-icon" aria-hidden="true">
                    <Check size={24} strokeWidth={2.4} />
                  </span>
                  <strong>Orçamento confirmado</strong>
                  <p>
                    {currentService.label} · Box {selectedBox} · {currentService.price}
                  </p>
                  <div className="home-phone-actions">
                    <button
                      type="button"
                      tabIndex={step === 4 ? 0 : -1}
                      className="home-phone-action-btn"
                      onClick={() => setStep(1)}
                    >
                      Voltar ao início
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
