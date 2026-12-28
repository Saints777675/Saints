import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { brand } from "@/config/brand";
import { platformDescription } from "@/config/landing";

const kineticWordmark = ["S", "A", "I", "N", "T", "S"] as const;

export function HomeOrbitalHero({ demoMode = false }: { demoMode?: boolean }) {
  const [first, second] = brand.promise.split(". ");

  return (
    <section className="landing-hero home-scene-hero" aria-labelledby="promise">
      <div className="home-orbital-stage" aria-hidden="true">
        <svg
          className="home-orbital-arc"
          viewBox="0 0 1200 540"
          fill="none"
          focusable="false"
        >
          <defs>
            <linearGradient id="home-orbital-hero-arc-stroke" x1="68" y1="0" x2="1132" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="rgba(143, 150, 164, 0.14)" />
              <stop offset="22%" stopColor="#8F96A4" stopOpacity="0.62" />
              <stop offset="42%" stopColor="#DCE1EB" stopOpacity="0.94" />
              <stop offset="50%" stopColor="#FFFFFF" />
              <stop offset="58%" stopColor="#DCE1EB" stopOpacity="0.94" />
              <stop offset="78%" stopColor="#8F96A4" stopOpacity="0.62" />
              <stop offset="100%" stopColor="rgba(143, 150, 164, 0.14)" />
            </linearGradient>
            <linearGradient id="home-orbital-hero-arc-halo" x1="600" y1="24" x2="600" y2="492" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="rgba(143, 150, 164, 0)" />
              <stop offset="58%" stopColor="rgba(220, 225, 235, 0.18)" />
              <stop offset="100%" stopColor="rgba(255, 255, 255, 0.44)" />
            </linearGradient>
            <radialGradient id="home-orbital-hero-nadir-glow" cx="50%" cy="88%" r="44%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
              <stop offset="36%" stopColor="#DCE1EB" stopOpacity="0.16" />
              <stop offset="72%" stopColor="rgba(143, 150, 164, 0.05)" />
              <stop offset="100%" stopColor="rgba(143, 150, 164, 0)" />
            </radialGradient>
            <radialGradient id="home-orbital-hero-crown-glow" cx="50%" cy="14%" r="50%">
              <stop offset="0%" stopColor="#DCE1EB" stopOpacity="0.18" />
              <stop offset="56%" stopColor="rgba(143, 150, 164, 0.06)" />
              <stop offset="100%" stopColor="rgba(143, 150, 164, 0)" />
            </radialGradient>
          </defs>

          <ellipse cx="600" cy="116" rx="510" ry="190" fill="url(#home-orbital-hero-crown-glow)" />
          <ellipse cx="600" cy="468" rx="370" ry="72" fill="url(#home-orbital-hero-nadir-glow)" />

          {/* Monumental U-shaped planetary rim descending from top */}
          <path
            d="M 74 -14 C 132 356, 338 476, 600 476 C 862 476, 1068 356, 1126 -14"
            stroke="url(#home-orbital-hero-arc-halo)"
            strokeWidth="12"
            strokeLinecap="round"
            opacity="0.48"
          />
          <path
            d="M 74 -14 C 132 356, 338 476, 600 476 C 862 476, 1068 356, 1126 -14"
            stroke="url(#home-orbital-hero-arc-stroke)"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M 150 -14 C 202 308, 372 424, 600 424 C 828 424, 998 308, 1050 -14"
            stroke="rgba(220, 225, 235, 0.16)"
            strokeWidth="1"
            strokeLinecap="round"
          />
          <ellipse cx="600" cy="476" rx="112" ry="2.2" fill="#FFFFFF" fillOpacity="0.72" />
        </svg>

        <div className="home-orbital-sphere">
          <svg
            viewBox="0 0 400 400"
            fill="none"
            focusable="false"
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
          >
            <defs>
              <linearGradient id="home-orbital-hero-sphere-rim" x1="64" y1="20" x2="336" y2="380" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.82" />
                <stop offset="38%" stopColor="#DCE1EB" stopOpacity="0.34" />
                <stop offset="72%" stopColor="rgba(143, 150, 164, 0.14)" />
                <stop offset="100%" stopColor="#DCE1EB" stopOpacity="0.46" />
              </linearGradient>
              <radialGradient id="home-orbital-hero-sphere-sheen" cx="50%" cy="16%" r="64%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.2" />
                <stop offset="48%" stopColor="#DCE1EB" stopOpacity="0.06" />
                <stop offset="100%" stopColor="rgba(143, 150, 164, 0)" />
              </radialGradient>
            </defs>
            <circle cx="200" cy="200" r="196" fill="url(#home-orbital-hero-sphere-sheen)" stroke="url(#home-orbital-hero-sphere-rim)" strokeWidth="1.25" />
            <path
              d="M 48 124 A 172 172 0 0 1 352 124"
              stroke="#FFFFFF"
              strokeOpacity="0.42"
              strokeWidth="1"
              strokeLinecap="round"
            />
          </svg>
          <span className="home-orbital-sweep" />
          <picture>
            <source
              media="(max-width: 560px), (max-width: 820px) and (max-resolution: 1.5dppx)"
              srcSet="/graphics/saints-cromo-mobile.webp"
            />
            <Image
              src="/graphics/saints-cromo.webp"
              alt=""
              width={960}
              height={754}
              unoptimized
              loading="eager"
              fetchPriority="high"
            />
          </picture>
        </div>

        <div className="home-kinetic-wordmark">
          {kineticWordmark.map((letter, i) => (
            <span
              key={`${letter}-${i}`}
              className="home-kinetic-letter"
              style={{ "--letter-index": i } as CSSProperties}
            >
              {letter}
            </span>
          ))}
        </div>
      </div>

      <div className="hero-copy home-hero-copy">
        <h1 id="promise">
          {first}.<br />
          {second}
        </h1>
        <p>{platformDescription}</p>
        <div className="hero-actions">
          {demoMode ? (
            <Link prefetch={false} href="/app" className="button primary button-sheen home-pill-cta">
              Entrar <ArrowRight size={16} aria-hidden="true" />
            </Link>
          ) : (
            <>
              <Link prefetch={false} href="/register" className="button primary button-sheen home-pill-cta">
                Criar conta <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <Link prefetch={false} href="/login" className="button secondary">
                Entrar
              </Link>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
