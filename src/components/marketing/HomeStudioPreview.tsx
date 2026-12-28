import Link from "next/link";
import { ArrowRight, CalendarDays, Gauge, Smartphone } from "lucide-react";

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
  return (
    <section
      className="wrap home-studio-preview"
      aria-labelledby="home-studio-preview-heading"
    >
      <div className="home-studio-preview-shell">
        <div className="home-studio-preview-header">
          <div className="home-studio-preview-heading-group">
            <p className="home-scene-kicker">
              Estética Automotiva · Prévia estática · dados fictícios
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
              className="button secondary home-pill-ghost"
            >
              Conhecer Estética Automotiva
            </Link>
            <Link
              prefetch={false}
              href={demoMode ? "/app" : "/login"}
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
    </section>
  );
}
