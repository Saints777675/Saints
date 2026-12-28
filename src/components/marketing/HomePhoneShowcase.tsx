"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, CheckCircle2, Settings } from "lucide-react";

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
  const [approved, setApproved] = useState(false);
  const [userInteracted, setUserInteracted] = useState(false);
  const [elapsed, setElapsed] = useState(5);

  useEffect(() => {
    if (variant !== "card" || userInteracted) return;
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motionQuery.matches) return;

    const intervalId = window.setInterval(() => {
      if (motionQuery.matches) return;
      setApproved((current) => {
        const next = !current;
        if (next) setElapsed(1);
        return next;
      });
    }, 4500);

    const handleMotionChange = () => {
      if (motionQuery.matches) window.clearInterval(intervalId);
    };
    motionQuery.addEventListener("change", handleMotionChange);

    return () => {
      window.clearInterval(intervalId);
      motionQuery.removeEventListener("change", handleMotionChange);
    };
  }, [variant, userInteracted]);

  useEffect(() => {
    if (variant !== "card" || !approved) return;
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motionQuery.matches) return;

    const timerId = window.setInterval(() => {
      setElapsed((prev) => prev + 1);
    }, 1000);

    return () => window.clearInterval(timerId);
  }, [variant, approved]);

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
        data-approved={approved ? "true" : "false"}
        data-spotlight=""
        data-scroll-reveal=""
      >
        <div className="home-starfield" aria-hidden="true" />
        <PerspectiveGrid className="home-perspective-grid" uid="card" approved={approved} />

        <div className="home-phone-copy">
          <p className="studio-demo-label">Demonstração interativa · dados fictícios</p>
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
            <span className="home-phone-note">
              {demoMode ? (
                <>
                  Painel livre da Estética Automotiva
                  <br />
                  Pronto para usar
                </>
              ) : (
                <>
                  Acesso ao painel da Estética Automotiva
                  <br />
                  Com login por estúdio
                </>
              )}
            </span>
          </div>
        </div>

        <div className="home-phone-device-wrap">
          <div className="home-phone-frame" data-approved={approved ? "true" : "false"}>
            <div className="home-phone-topbar" aria-hidden="true">
              <Settings size={14} />
              <span>SAINTS</span>
              <CheckCircle2 size={14} />
            </div>
            <div className="home-phone-vehicle-pill">BMW 320i · ABC-4D21</div>
            <PhoneDottedGlobe uid="card" approved={approved} />
            <div className="home-phone-status-readout" aria-live="polite">
              <strong>{approved ? "Orçamento aprovado" : "Aguardando aprovação"}</strong>
              <span
                style={
                  approved
                    ? { fontFamily: "var(--font-geist-mono), monospace", fontVariantNumeric: "tabular-nums" }
                    : undefined
                }
              >
                {approved ? formatElapsedTime(elapsed) : "Orçamento #1042 · R$ 1.850"}
              </span>
            </div>
            <button
              type="button"
              className="home-phone-ring-btn"
              aria-pressed={approved}
              aria-label={
                approved
                  ? "Alternar demonstração para aguardando aprovação"
                  : "Simular aprovação do orçamento no celular"
              }
              onClick={() => {
                setUserInteracted(true);
                const reducedMotion =
                  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                setApproved((current) => {
                  const next = !current;
                  if (next) setElapsed(reducedMotion ? 5 : 1);
                  return next;
                });
              }}
            >
              <Check size={22} strokeWidth={2.2} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
