"use client";
import { useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, Menu } from "lucide-react";
import { automotiveSegment } from "@/config/segments";
import { Signature } from "@/components/layout/Signature";

export function SiteHeader({ chromeMark = false, home = false, automotive = false, demoMode = false }: { chromeMark?: boolean; home?: boolean; automotive?: boolean; demoMode?: boolean }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();
  const sectionLinks = automotive ? <>
    <a href="#como-funciona">Como funciona</a>
    <a href="#no-seu-negocio">No seu estúdio</a>
    <a href="#duvidas">Dúvidas</a>
  </> : null;
  const solutions = (mobile: boolean) => <details className="solutions-nav" onKeyDown={event => {
    if (event.key === "Escape" && event.currentTarget.open) {
      event.stopPropagation();
      event.currentTarget.open = false;
      event.currentTarget.querySelector("summary")?.focus();
    }
  }}>
    <summary className="button secondary">Soluções <ChevronDown size={15} aria-hidden="true"/></summary>
    <div className={mobile ? "" : "solutions-popover"}>
      <Link
        className="segment-nav-link"
        prefetch={false}
        href={automotiveSegment.href}
        aria-current={pathname === automotiveSegment.href ? "page" : undefined}
        onClick={event => {
          const details = event.currentTarget.closest("details");
          if (details) details.open = false;
        }}
      >
        {automotiveSegment.name}
      </Link>
    </div>
  </details>;

  if (!home) {
    return <header className="site-header"><div className="site-bar">
      <Link prefetch={false} href="/" className="site-brand" aria-label="Saints, início"><Signature chromeMark={chromeMark}/></Link>
      <nav aria-label="Navegação principal">{solutions(false)}</nav>
      <div className="header-actions">
        {demoMode ? (
          <Link prefetch={false} className="button primary button-sheen" href="/app">Entrar</Link>
        ) : (
          <>
            <Link prefetch={false} className="login" href="/login">Entrar</Link>
            <Link prefetch={false} className="button primary button-sheen" href="/register">Criar conta</Link>
          </>
        )}
      </div>
      <details className="mobile-menu" ref={menu} onKeyDown={event => {
        if (event.key === "Escape" && menu.current) {
          menu.current.open = false;
          menu.current.querySelector("summary")?.focus();
        }
      }}>
        <summary aria-label="Menu de navegação"><Menu size={22}/></summary>
        <nav aria-label="Navegação móvel" onClick={event => {
          const link = (event.target as HTMLElement).closest("a");
          if (link && menu.current) menu.current.open = false;
        }}>
          {solutions(true)}
          {demoMode ? (
            <Link prefetch={false} href="/app">Entrar</Link>
          ) : (
            <>
              <Link prefetch={false} href="/login">Entrar</Link>
              <Link prefetch={false} href="/register">Criar conta</Link>
            </>
          )}
        </nav>
      </details>
    </div></header>;
  }

  return <header className="site-header site-header--floating"><div className="site-bar home-nav-pill">
    <Link prefetch={false} href="/" className="site-brand home-pill-brand" aria-label="Saints, início">
      <Signature chromeMark={chromeMark} symbolOnly/>
      <span className="home-brand-wordmark">SAINTS</span>
    </Link>
    <nav aria-label="Navegação principal" className="home-pill-links">
      {solutions(false)}
      {sectionLinks}
    </nav>
    <div className="header-actions">
      {demoMode ? (
        <Link prefetch={false} className="button primary button-sheen home-pill-cta" href="/app">Entrar</Link>
      ) : (
        <>
          <Link prefetch={false} className="login" href="/login">Entrar</Link>
          <Link prefetch={false} className="button primary button-sheen home-pill-cta" href="/register">Criar conta</Link>
        </>
      )}
    </div>
    <details className="mobile-menu" ref={menu} onKeyDown={event => {
      if (event.key === "Escape" && menu.current) {
        menu.current.open = false;
        menu.current.querySelector("summary")?.focus();
      }
    }}>
      <summary aria-label="Menu de navegação"><Menu size={22} aria-hidden="true"/></summary>
      <nav aria-label="Navegação móvel" onClick={event => {
        const link = (event.target as HTMLElement).closest("a");
        if (link && menu.current) menu.current.open = false;
      }}>
        {solutions(true)}
        {sectionLinks}
        {demoMode ? (
          <Link prefetch={false} href="/app">Entrar</Link>
        ) : (
          <>
            <Link prefetch={false} href="/login">Entrar</Link>
            <Link prefetch={false} href="/register">Criar conta</Link>
          </>
        )}
      </nav>
    </details>
  </div></header>;
}
