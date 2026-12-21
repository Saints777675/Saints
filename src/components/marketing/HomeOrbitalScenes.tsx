import type { CSSProperties } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  Car,
  Check,
  Gauge,
  MapPin,
  MessageCircle,
  Plus,
} from "lucide-react";
import { automotiveStudioHighlights, questions } from "@/config/landing";
import { automotiveSegment } from "@/config/segments";
import { HomePhoneShowcase } from "./HomePhoneShowcase";

const howItWorksSteps = [
  {
    icon: Car,
    title: "Clientes e veículos",
    detail:
      "Vincule vários carros por cliente com busca rápida por nome, telefone ou placa.",
  },
  {
    icon: MessageCircle,
    title: "Orçamento no WhatsApp",
    detail:
      "Envie um link individual para o cliente aprovar no celular sem precisar criar conta.",
  },
  {
    icon: CalendarDays,
    title: "Agenda por box",
    detail:
      "Reserve horários por box em visão Dia ou Semana, inclusive em serviços de vários dias.",
  },
  {
    icon: Gauge,
    title: "Hoje no pátio",
    detail:
      "Avance cada veículo por chegada, execução, pronto e entrega com horários gravados.",
  },
  {
    icon: MapPin,
    title: "Retorno e avaliação",
    detail:
      "Programe a próxima manutenção na entrega e compartilhe o link do Google Maps.",
  },
] as const;

type GlobeDot = {
  key: string;
  cx: string;
  cy: string;
  r: string;
  fill: "#FFFFFF" | "#DCE1EB" | "#9CA3B0";
  opacity: string;
};

function buildHalftoneGlobeDots(): readonly GlobeDot[] {
  const cx0 = 180;
  const cy0 = 180;
  const radius = 136;
  const colatitudesDeg = [0, 12, 23, 34, 45, 55, 65, 74, 82, 88.5];
  const dots: GlobeDot[] = [];

  for (let ringIdx = 0; ringIdx < colatitudesDeg.length; ringIdx += 1) {
    const theta = (colatitudesDeg[ringIdx] * Math.PI) / 180;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const ringRadius = radius * sinT;
    const count = ringIdx === 0 ? 1 : Math.max(8, Math.round(44 * sinT));

    for (let i = 0; i < count; i += 1) {
      const lon = (2 * Math.PI * i) / count + (ringIdx % 2 === 0 ? 0 : Math.PI / count);
      const px = cx0 + ringRadius * Math.cos(lon);
      const py = cy0 + ringRadius * Math.sin(lon);
      const harmonic =
        0.5 +
        0.5 * Math.sin(3 * lon + theta * 2.4) * Math.cos(2 * lon - theta * 1.3);
      const rimBoost = 1 - cosT;
      const intensity = Math.min(1, 0.28 + 0.44 * harmonic + 0.34 * rimBoost);
      const dotRadius = 0.95 + 1.15 * harmonic + 0.28 * cosT;
      const fill: GlobeDot["fill"] =
        intensity > 0.76 ? "#FFFFFF" : intensity > 0.52 ? "#DCE1EB" : "#9CA3B0";
      const opacity = Math.min(0.96, 0.22 + intensity * 0.72);

      dots.push({
        key: `${ringIdx}-${i}`,
        cx: px.toFixed(2),
        cy: py.toFixed(2),
        r: dotRadius.toFixed(2),
        fill,
        opacity: opacity.toFixed(2),
      });
    }
  }

  return dots;
}

const halftoneGlobeDots = buildHalftoneGlobeDots();

const radarStars = [
  { cx: 88, cy: 94, r: 1.5, opacity: 0.42, halo: false },
  { cx: 136, cy: 62, r: 1.8, opacity: 0.55, halo: false },
  { cx: 168, cy: 108, r: 1.3, opacity: 0.35, halo: false },
  { cx: 274, cy: 96, r: 1.9, opacity: 0.78, halo: false },
  { cx: 296, cy: 56, r: 2.3, opacity: 0.96, halo: true },
  { cx: 342, cy: 46, r: 2.0, opacity: 0.9, halo: true },
  { cx: 368, cy: 78, r: 2.2, opacity: 0.92, halo: true },
  { cx: 394, cy: 58, r: 1.5, opacity: 0.68, halo: false },
] as const;

function FresnelOrbSvg() {
  return (
    <svg
      viewBox="0 0 320 260"
      width="320"
      height="260"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id="saints-fresnel-aura" cx="62%" cy="52%" r="48%">
          <stop offset="0%" stopColor="#DCE1EB" stopOpacity="0.24" />
          <stop offset="56%" stopColor="#8F96A4" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="saints-fresnel-beam-outer" x1="16" y1="8" x2="182" y2="146" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
          <stop offset="54%" stopColor="#DCE1EB" stopOpacity="0.11" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="saints-fresnel-beam-core" x1="24" y1="4" x2="152" y2="122" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.62" />
          <stop offset="65%" stopColor="#DCE1EB" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="saints-fresnel-carbon" cx="34%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#13151B" />
          <stop offset="46%" stopColor="#0B0C10" />
          <stop offset="100%" stopColor="#050507" />
        </radialGradient>
        <radialGradient id="saints-fresnel-caustic" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.56" />
          <stop offset="48%" stopColor="#DCE1EB" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="saints-fresnel-rim-grad" x1="160" y1="58" x2="238" y2="196" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#DCE1EB" stopOpacity="0.35" />
          <stop offset="46%" stopColor="#FFFFFF" stopOpacity="0.98" />
          <stop offset="82%" stopColor="#DCE1EB" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#8F96A4" stopOpacity="0.12" />
        </linearGradient>
        <clipPath id="saints-fresnel-sphere-clip">
          <circle cx="160" cy="136" r="78" />
        </clipPath>
        <mask id="saints-fresnel-rim-mask">
          <circle cx="160" cy="136" r="78" fill="#FFFFFF" />
          <circle cx="153" cy="136" r="76.4" fill="#000000" />
        </mask>
      </defs>

      <circle cx="182" cy="136" r="114" fill="url(#saints-fresnel-aura)" />
      <polygon points="8,16 70,2 184,124 128,162" fill="url(#saints-fresnel-beam-outer)" />

      <circle cx="160" cy="136" r="78" fill="url(#saints-fresnel-carbon)" stroke="#FFFFFF" strokeOpacity="0.08" strokeWidth="1" />

      <g clipPath="url(#saints-fresnel-sphere-clip)">
        <ellipse cx="160" cy="136" rx="78" ry="28" stroke="#FFFFFF" strokeOpacity="0.05" strokeWidth="0.9" />
        <ellipse cx="160" cy="136" rx="46" ry="78" stroke="#FFFFFF" strokeOpacity="0.05" strokeWidth="0.9" />
        <ellipse
          cx="114"
          cy="92"
          rx="36"
          ry="16"
          transform="rotate(-40 114 92)"
          fill="url(#saints-fresnel-caustic)"
        />
      </g>

      <circle
        cx="160"
        cy="136"
        r="78"
        fill="url(#saints-fresnel-rim-grad)"
        mask="url(#saints-fresnel-rim-mask)"
      />

      <polygon points="24,6 50,2 148,112 132,126" fill="url(#saints-fresnel-beam-core)" />
      <line
        x1="34"
        y1="4"
        x2="132"
        y2="98"
        stroke="#FFFFFF"
        strokeOpacity="0.52"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
      <circle cx="72" cy="44" r="1.3" fill="#FFFFFF" fillOpacity="0.72" />
      <circle cx="96" cy="58" r="1" fill="#DCE1EB" fillOpacity="0.55" />
    </svg>
  );
}

function RadarArcSvg() {
  return (
    <svg
      viewBox="0 0 440 190"
      width="440"
      height="190"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="saints-radar-horizon" x1="24" y1="130" x2="416" y2="130" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#8F96A4" stopOpacity="0.06" />
          <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.88" />
          <stop offset="100%" stopColor="#8F96A4" stopOpacity="0.08" />
        </linearGradient>
        <linearGradient id="saints-radar-sweep" x1="220" y1="72.5" x2="404" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
          <stop offset="58%" stopColor="#DCE1EB" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="saints-radar-node-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.46" />
          <stop offset="55%" stopColor="#DCE1EB" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
      </defs>

      <path
        d="M 2 162 A 285 285 0 0 1 438 162"
        stroke="#FFFFFF"
        strokeOpacity="0.07"
        strokeWidth="1"
      />
      <path
        d="M 56 180 A 195 195 0 0 1 384 180"
        stroke="#DCE1EB"
        strokeOpacity="0.14"
        strokeWidth="1"
        strokeDasharray="3 6"
      />

      <polygon points="220,72.5 394,14 428,116" fill="url(#saints-radar-sweep)" />
      <line
        x1="220"
        y1="72.5"
        x2="394"
        y2="14"
        stroke="#FFFFFF"
        strokeOpacity="0.46"
        strokeWidth="1.1"
      />

      <path
        d="M 24 174 A 240 240 0 0 1 416 174"
        stroke="url(#saints-radar-horizon)"
        strokeWidth="1.6"
      />

      {radarStars.map((star, idx) => (
        <g key={idx}>
          {star.halo ? (
            <circle
              cx={star.cx}
              cy={star.cy}
              r={star.r * 3.1}
              stroke="#FFFFFF"
              strokeOpacity="0.24"
              strokeWidth="0.9"
            />
          ) : null}
          <circle
            cx={star.cx}
            cy={star.cy}
            r={star.r}
            fill="#FFFFFF"
            fillOpacity={star.opacity}
          />
        </g>
      ))}

      <circle cx="220" cy="72.5" r="24" fill="url(#saints-radar-node-glow)" />
      <circle cx="220" cy="72.5" r="8.5" fill="#0B0C10" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="1.2" />
      <circle cx="220" cy="72.5" r="3.6" fill="#FFFFFF" />
    </svg>
  );
}

function EclipseOrbSvg() {
  return (
    <svg
      viewBox="0 0 340 260"
      width="340"
      height="260"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id="saints-eclipse-bloom" cx="34%" cy="50%" r="52%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
          <stop offset="38%" stopColor="#DCE1EB" stopOpacity="0.14" />
          <stop offset="74%" stopColor="#8F96A4" stopOpacity="0.04" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="saints-eclipse-plume" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.24" />
          <stop offset="62%" stopColor="#DCE1EB" stopOpacity="0.07" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="saints-eclipse-crescent" x1="96" y1="74" x2="152" y2="196" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#DCE1EB" stopOpacity="0.55" />
          <stop offset="48%" stopColor="#FFFFFF" stopOpacity="1" />
          <stop offset="85%" stopColor="#DCE1EB" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#8F96A4" stopOpacity="0.2" />
        </linearGradient>
        <radialGradient id="saints-eclipse-occluder" cx="62%" cy="48%" r="64%">
          <stop offset="0%" stopColor="#050507" />
          <stop offset="75%" stopColor="#000000" />
          <stop offset="100%" stopColor="#0B0C10" />
        </radialGradient>
        <radialGradient id="saints-eclipse-diamond" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
          <stop offset="35%" stopColor="#DCE1EB" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
      </defs>

      <ellipse cx="114" cy="130" rx="112" ry="98" fill="url(#saints-eclipse-bloom)" />
      <ellipse cx="86" cy="130" rx="82" ry="30" fill="url(#saints-eclipse-plume)" />

      <circle cx="173.5" cy="130" r="80.5" fill="#DCE1EB" fillOpacity="0.12" />
      <circle cx="175.2" cy="130" r="77.6" fill="url(#saints-eclipse-crescent)" />

      <circle
        cx="182"
        cy="130"
        r="76"
        fill="url(#saints-eclipse-occluder)"
        stroke="#FFFFFF"
        strokeOpacity="0.06"
        strokeWidth="1"
      />

      <circle cx="105.5" cy="112" r="18" fill="url(#saints-eclipse-diamond)" />
      <circle cx="105.5" cy="112" r="2.4" fill="#FFFFFF" />
    </svg>
  );
}

function HalftoneGlobeSvg() {
  return (
    <svg
      viewBox="0 0 360 360"
      width="360"
      height="360"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id="saints-globe-halo" cx="50%" cy="22%" r="64%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
          <stop offset="48%" stopColor="#DCE1EB" stopOpacity="0.07" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="saints-globe-core" cx="50%" cy="32%" r="70%">
          <stop offset="0%" stopColor="#13151B" />
          <stop offset="56%" stopColor="#0B0C10" />
          <stop offset="100%" stopColor="#050507" />
        </radialGradient>
        <linearGradient id="saints-globe-crown" x1="52" y1="128" x2="308" y2="128" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#8F96A4" stopOpacity="0.05" />
          <stop offset="26%" stopColor="#DCE1EB" stopOpacity="0.62" />
          <stop offset="50%" stopColor="#FFFFFF" stopOpacity="1" />
          <stop offset="74%" stopColor="#DCE1EB" stopOpacity="0.62" />
          <stop offset="100%" stopColor="#8F96A4" stopOpacity="0.05" />
        </linearGradient>
      </defs>

      <circle cx="180" cy="180" r="168" fill="url(#saints-globe-halo)" />
      <circle cx="180" cy="180" r="138" fill="url(#saints-globe-core)" />

      <g className="home-halftone-rotor">
        <circle cx="180" cy="180" r="138" fill="none" />
        <ellipse cx="180" cy="180" rx="136" ry="52" stroke="#FFFFFF" strokeOpacity="0.05" strokeWidth="0.8" />
        <ellipse cx="180" cy="180" rx="52" ry="136" stroke="#FFFFFF" strokeOpacity="0.05" strokeWidth="0.8" />
        <circle cx="180" cy="180" r="96" stroke="#FFFFFF" strokeOpacity="0.05" strokeWidth="0.8" strokeDasharray="2 5" />
        {halftoneGlobeDots.map((dot) => (
          <circle
            key={dot.key}
            cx={dot.cx}
            cy={dot.cy}
            r={dot.r}
            fill={dot.fill}
            fillOpacity={dot.opacity}
          />
        ))}
      </g>

      <circle cx="180" cy="180" r="138" stroke="#FFFFFF" strokeOpacity="0.12" strokeWidth="1" />
      <path
        d="M 50.5 132.5 A 138 138 0 0 1 309.5 132.5"
        stroke="url(#saints-globe-crown)"
        strokeWidth="5"
        strokeOpacity="0.24"
        strokeLinecap="round"
      />
      <path
        d="M 50.5 132.5 A 138 138 0 0 1 309.5 132.5"
        stroke="url(#saints-globe-crown)"
        strokeWidth="1.85"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function HomeOrbitalScenes() {
  return (
    <>
      <section
        id="solucoes"
        tabIndex={-1}
        className="wrap marketing-block home-scene-fresnel"
        aria-labelledby="segment-title"
      >
        <div className="home-fresnel-orb" aria-hidden="true">
          <FresnelOrbSvg />
        </div>

        <div className="home-scene-header" data-scroll-reveal="">
          <span className="home-scene-kicker">{automotiveSegment.badge}</span>
          <h2 id="segment-title">Soluções por segmento</h2>
          <p>
            A versão da Saints para Estética Automotiva reúne orçamento no celular, agenda por box, controle de pátio e retornos em um só espaço aberto.
          </p>
        </div>

        <div className="home-dual-bento">
          <article
            className="home-bento-card home-bento-radar"
            data-spotlight=""
            data-scroll-reveal=""
          >
            <div className="home-radar-graphic" aria-hidden="true">
              <RadarArcSvg />
            </div>
            <h3>Estética Automotiva · Agenda por box</h3>
            <p>
              Organize reservas nas visões Dia e Semana completa, bloqueie horários e acompanhe serviços de vários dias sem choques de box.
            </p>
            <div className="home-bento-actions">
              <Link
                prefetch={false}
                href="/app"
                className="button primary button-sheen home-pill-cta"
              >
                Entrar <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </article>

          <article
            className="home-bento-card home-bento-matrix"
            data-spotlight=""
            data-scroll-reveal=""
          >
            <div className="home-matrix-graphic" aria-hidden="true">
              {Array.from({ length: 15 }, (_, index) => (
                <div
                  key={index}
                  className={
                    index === 7
                      ? "home-matrix-tile home-matrix-tile--active"
                      : "home-matrix-tile"
                  }
                >
                  {index === 7 ? <Check size={18} aria-hidden="true" /> : null}
                </div>
              ))}
            </div>
            <h3>Orçamentos, Pátio e Google Maps</h3>
            <p>
              Compartilhe links individuais pelo WhatsApp, conduza o veículo da chegada à entrega no Hoje e gere o link de avaliação do estúdio.
            </p>
            <div className="home-bento-actions">
              <Link
                prefetch={false}
                href={automotiveSegment.href}
                className="button secondary home-pill-ghost"
              >
                Conhecer Estética Automotiva <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </article>
        </div>
      </section>

      <section
        id="como-funciona"
        tabIndex={-1}
        className="wrap marketing-block home-scene-eclipse"
        aria-labelledby="how-it-works-title"
      >
        <div className="home-eclipse-orb" aria-hidden="true">
          <EclipseOrbSvg />
        </div>

        <div className="home-scene-header" data-scroll-reveal="">
          <span className="home-scene-kicker">Fluxo completo</span>
          <h2 id="how-it-works-title">Como funciona na estética automotiva</h2>
          <p>
            Do cadastro da placa e envio no WhatsApp até o box reservado, a entrega registrada e o retorno de manutenção.
          </p>
        </div>

        <ol className="home-stagger-cards">
          {howItWorksSteps.map(({ icon: Icon, title, detail }, index) => (
            <li
              key={title}
              className="home-stagger-card"
              style={{ "--stagger-index": index } as CSSProperties}
              data-spotlight=""
              data-scroll-reveal=""
            >
              <span className="home-stagger-icon" aria-hidden="true">
                <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
              </span>
              <h3>{title}</h3>
              <p>{detail}</p>
            </li>
          ))}
        </ol>
      </section>

      <section
        id="no-seu-negocio"
        tabIndex={-1}
        className="wrap marketing-block home-scene-globe"
        aria-labelledby="studio-business-title"
      >
        <div className="home-halftone-stage">
          <div
            className="home-globe-callout home-globe-callout--left"
            data-scroll-reveal=""
          >
            <div className="home-callout-copy">
              <strong>4 etapas</strong>
              <span>da chegada à entrega no Hoje</span>
            </div>
            <span className="home-callout-line" aria-hidden="true">
              <span className="home-callout-pin" />
            </span>
          </div>

          <div className="home-halftone-globe" aria-hidden="true">
            <HalftoneGlobeSvg />
          </div>

          <div
            className="home-globe-callout home-globe-callout--right"
            data-scroll-reveal=""
          >
            <span className="home-callout-line" aria-hidden="true">
              <span className="home-callout-pin" />
            </span>
            <div className="home-callout-copy">
              <strong>0 choques</strong>
              <span>proteção de horário por box</span>
            </div>
          </div>
        </div>

        <div className="home-globe-caption" data-scroll-reveal="">
          <span className="home-scene-kicker">Rotina do estúdio</span>
          <h2 id="studio-business-title">
            A Saints no seu negócio de estética automotiva.
          </h2>
          <p>
            Cada etapa foi desenhada para os serviços técnicos, tempos de box e recorrência de manutenção do seu estúdio.
          </p>
        </div>

        <div className="accordion accordion--studio home-routines-accordion">
          {automotiveStudioHighlights.map(([name, description]) => (
            <details key={name} name="rotinas-estetica" data-scroll-reveal="">
              <summary>
                <span>{name}</span>
                <span className="faq-icon" aria-hidden="true">
                  <Plus size={15} />
                </span>
              </summary>
              <p>{description}</p>
            </details>
          ))}
        </div>
      </section>

      <section
        id="duvidas"
        className="wrap marketing-block split-block home-faq-scene"
        aria-labelledby="faq-title"
      >
        <div data-scroll-reveal="">
          <h2 id="faq-title">
            Perguntas
            <br />
            frequentes.
          </h2>
          <p className="faq-lead">
            Respostas diretas sobre a operação do seu estúdio na Saints.
          </p>
        </div>
        <div className="accordion accordion--luminous">
          {questions.map(([q, a], index) => (
            <details
              key={q}
              open={index === 0 ? true : undefined}
              data-scroll-reveal=""
            >
              <summary>
                <span>{q}</span>
                <span className="faq-icon" aria-hidden="true">
                  <Plus size={15} />
                </span>
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section
        className="home-closing-scene"
        aria-labelledby="next-step"
        data-spotlight=""
      >
        <div className="home-closing-copy" data-scroll-reveal="">
          <span className="home-scene-kicker">Acesso imediato</span>
          <h2 id="next-step">
            Pronto para levar sua estética
            <br />
            automotiva a outro nível?
          </h2>
          <p>
            Clique em Entrar para abrir diretamente o painel da Saints Estética Automotiva.
          </p>
          <div className="hero-actions">
            <Link
              prefetch={false}
              href="/app"
              className="button primary button-sheen home-pill-cta"
            >
              Entrar <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
        <HomePhoneShowcase variant="peek" />
      </section>
    </>
  );
}
