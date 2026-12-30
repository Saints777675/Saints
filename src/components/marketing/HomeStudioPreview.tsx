"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Gauge,
  Layers,
  Smartphone,
  Sparkles,
} from "lucide-react";

const yardStages = [
  { label: "Chegada", active: false },
  { label: "Execução", active: true },
  { label: "Pronto", active: false },
  { label: "Entrega", active: false },
] as const;

const boxScheduleRows = [
  { box: "Box 1", time: "09:00", service: "Polimento Técnico" },
  { box: "Box 2", time: "10:00", service: "PPF Frontal" },
  { box: "Box 3", time: "14:00", service: "Lavagem Detalhada" },
] as const;

export function HomeStudioPreview({ demoMode = false }: { demoMode?: boolean }) {
  const [activeSlide, setActiveSlide] = useState<0 | 1>(0);
  const goPrev = () => setActiveSlide((prev) => (prev === 0 ? 1 : 0));
  const goNext = () => setActiveSlide((prev) => (prev === 1 ? 0 : 1));

  return (
    <section
      className="wrap home-studio-preview"
      aria-labelledby="home-studio-preview-heading"
    >
      <div className="home-versions-carousel" role="region" aria-roledescription="carrossel" aria-label="Versões da Saints">
        <div
          className="home-versions-carousel-track"
          style={{ transform: `translateX(-${activeSlide * 100}%)` }}
        >
          <div className="home-versions-carousel-slide" aria-hidden={activeSlide !== 0}>
            <div className="home-studio-preview-shell">
              <div className="home-studio-preview-header">
                <div className="home-studio-preview-heading-group">
                  <p className="home-scene-kicker">
                    Estética Automotiva
                  </p>
                  <h2 id="home-studio-preview-heading">
                    Operação do estúdio em um só painel
                  </h2>
                  <p className="home-studio-preview-lead">
                    Visão rápida do pátio do dia, horários por box sem sobreposição e
                    aprovação do orçamento direto no celular do cliente.
                  </p>
                </div>

                <div className="home-studio-preview-actions">
                  <Link
                    prefetch={false}
                    href="/estetica-automotiva"
                    tabIndex={activeSlide === 0 ? undefined : -1}
                    className="button secondary home-pill-ghost"
                  >
                    Conhecer Estética Automotiva
                  </Link>
                  <Link
                    prefetch={false}
                    href={demoMode ? "/app" : "/login"}
                    tabIndex={activeSlide === 0 ? undefined : -1}
                    className="button primary button-sheen home-pill-cta"
                  >
                    Entrar <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                </div>
              </div>

              <div className="home-studio-preview-grid">
                <article className="home-studio-preview-card">
                  <div className="home-studio-preview-card-head">
                    <span className="home-studio-preview-card-kicker">
                      <Gauge size={15} aria-hidden="true" />
                      Pátio do dia
                    </span>
                    <h3>Hoje</h3>
                  </div>
                  <p className="home-studio-preview-summary">
                    Box 1 · Polimento · BMW 320i · ABC-4D21
                  </p>
                  <ul className="home-studio-preview-stages" aria-label="Etapas no pátio">
                    {yardStages.map((stage) => (
                      <li
                        key={stage.label}
                        className={
                          stage.active
                            ? "home-studio-preview-stage is-active"
                            : "home-studio-preview-stage"
                        }
                      >
                        {stage.label}
                      </li>
                    ))}
                  </ul>
                </article>

                <article className="home-studio-preview-card">
                  <div className="home-studio-preview-card-head">
                    <span className="home-studio-preview-card-kicker">
                      <CalendarDays size={15} aria-hidden="true" />
                      Capacidade por box
                    </span>
                    <h3>Agenda por box</h3>
                  </div>
                  <ul className="home-studio-preview-schedule">
                    {boxScheduleRows.map((row) => (
                      <li key={row.box}>
                        <span className="home-studio-preview-slot-meta">
                          {row.box} · {row.time}
                        </span>
                        <strong>{row.service}</strong>
                      </li>
                    ))}
                  </ul>
                </article>

                <article className="home-studio-preview-card">
                  <div className="home-studio-preview-card-head">
                    <span className="home-studio-preview-card-kicker">
                      <Smartphone size={15} aria-hidden="true" />
                      Link no WhatsApp
                    </span>
                    <h3>Aprovação no celular</h3>
                  </div>
                  <div className="home-studio-preview-approval">
                    <div className="home-studio-preview-approval-top">
                      <span>Orçamento #1042</span>
                      <strong>R$ 1.850</strong>
                    </div>
                    <p className="home-studio-preview-summary">
                      BMW 320i · ABC-4D21
                    </p>
                    <span className="home-studio-preview-approval-badge">
                      Aprovado pelo celular sem criar conta
                    </span>
                  </div>
                </article>
              </div>
            </div>
          </div>

          <div className="home-versions-carousel-slide" aria-hidden={activeSlide !== 1}>
            <div className="home-studio-preview-shell home-versions-upcoming-shell">
              <div className="home-studio-preview-heading-group">
                <p className="home-scene-kicker">
                  <Sparkles size={14} aria-hidden="true" />
                  Em desenvolvimento
                </p>
                <h2>Novas versões em breve</h2>
                <p className="home-studio-preview-lead">
                  Mais versões especializadas estão sendo desenvolvidas pela equipe
                  da Saints e em breve serão lançadas para novos segmentos.
                </p>
              </div>

              <div className="home-versions-upcoming-footer">
                <span className="home-studio-preview-approval-badge home-versions-badge">
                  <Layers size={14} aria-hidden="true" />
                  Lançamentos contínuos
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="home-versions-carousel-controls">
          <button
            type="button"
            className="home-versions-carousel-arrow"
            onClick={goPrev}
            aria-label="Ver versão anterior"
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="home-versions-carousel-arrow"
            onClick={goNext}
            aria-label="Ver próxima versão"
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
