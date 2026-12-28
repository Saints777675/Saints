import type { ReactNode } from "react";
import Link from "next/link";
import { Signature } from "@/components/layout/Signature";
import { navigation } from "@/config/landing";
import { CookieControls } from "@/features/public/CookieControls";
import { policyLinks } from "@/features/public/policies";
import { AccessProvider, NoticeButton } from "./Access";
import { MotionSurface } from "./MotionSurface";
import { SiteHeader } from "./SiteHeader";
import "@/styles/landing.css";

export function MarketingFrame({ children, home = false, automotive = false, demoMode = false }: { children: ReactNode; home?: boolean; automotive?: boolean; demoMode?: boolean }) {
  return <div id="inicio" className={home || automotive ? "landing landing-home" : "landing"}>
    <AccessProvider>
      <MotionSurface/>
      <a className="skip" href="#conteudo">Ir para o conteúdo</a>
      <SiteHeader chromeMark home={home || automotive} automotive={automotive} demoMode={demoMode}/>
      <main id="conteudo">{children}</main>
      <footer className="site-footer">
        <div className="wrap footer-columns">
          <div className="footer-brand">
            <a href="#inicio" aria-label="Saints, voltar ao início"><Signature chromeMark/></a>
            <p className="footer-tagline">{automotive ? "Operação de estúdios de estética automotiva em um só painel." : "Gestão com IA para negócios de serviços."}</p>
          </div>
          {automotive && <div><h2>Plataforma</h2>{navigation.map(([name, href]) => <Link prefetch={false} key={href} href={href}>{name}</Link>)}</div>}
          <div>
            <h2>Institucional</h2>
            <NoticeButton notice="contact">Contato</NoticeButton>
          </div>
          <div><h2>Políticas</h2>{policyLinks.map(({ href, title }) => <Link prefetch={false} key={href} href={href}>{title}</Link>)}<CookieControls/></div>
        </div>
        <div className="wrap footer-monument" aria-hidden="true" data-spotlight="">
          <span className="footer-wordmark">
            <span className="footer-wordmark-solid">SAINT</span>
            <span className="footer-wordmark-outline">S</span>
          </span>
        </div>
      </footer>
      <CookieControls banner/>
    </AccessProvider>
  </div>;
}
