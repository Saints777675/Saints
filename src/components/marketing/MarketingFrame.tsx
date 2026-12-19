import type { ReactNode } from "react";
import Link from "next/link";
import { Signature } from "@/components/layout/Signature";
import { openStudioAccessEnabled } from "@/config/environment";
import { navigation } from "@/config/landing";
import { CookieControls } from "@/features/public/CookieControls";
import { policyLinks } from "@/features/public/policies";
import { AccessProvider, NoticeButton } from "./Access";
import { SiteHeader } from "./SiteHeader";
import "@/styles/landing.css";

export function MarketingFrame({children}: {children: ReactNode}) {
  const openAccess = openStudioAccessEnabled();
  return <div id="inicio" className="landing">
    <AccessProvider>
      <a className="skip" href="#conteudo">Ir para o conteúdo</a>
      <SiteHeader chromeMark openAccess={openAccess}/>
      <main id="conteudo">{children}</main>
      <footer className="site-footer">
        <div className="wrap footer-columns">
          <div><a href="#inicio" aria-label="Saints, voltar ao início"><Signature chromeMark/></a></div>
          <div><h3>Plataforma</h3>{navigation.map(([name,href])=><Link prefetch={false} key={href} href={href}>{name}</Link>)}</div>
          <div>
            <h3>Institucional</h3>
            <NoticeButton notice="contact">Contato</NoticeButton>
          </div>
          <div><h3>Políticas</h3>{policyLinks.map(({href,title})=><Link prefetch={false} key={href} href={href}>{title}</Link>)}<CookieControls/></div>
        </div>
      </footer>
      <CookieControls banner/>
    </AccessProvider>
  </div>;
}
