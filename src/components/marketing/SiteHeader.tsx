"use client";
import { useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, Menu, Sparkles } from "lucide-react";
import { navigation } from "@/config/landing";
import { availableSegments } from "@/config/segments";
import { Signature } from "@/components/layout/Signature";
export function SiteHeader({chromeMark = false}: {chromeMark?: boolean}) {
  const menu = useRef<HTMLDetailsElement>(null);
  const solutionsMenu = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();
  const segmentLinks = availableSegments.map(({href, name})=>
    <Link prefetch={false} key={href} href={href} aria-current={pathname===href?"page":undefined} className="segment-nav-link">{name}</Link>
  );
  function navigationItems(mobile: boolean) {
    return navigation.map(([label,url]) => {
      const link = <Link prefetch={false} href={url} key={url} aria-current={pathname===url?"page":undefined}>{label}</Link>;
      if (url !== "/solutions" || segmentLinks.length === 0) return link;
      if (mobile) return [link, ...segmentLinks];
      return <div className="solutions-nav" key={url}>
        {link}
        <details ref={solutionsMenu}
          onBlur={event=>{
            if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
          }}
          onKeyDown={event=>{
            if (event.key === "Escape" && event.currentTarget.open) {
              event.currentTarget.open = false;
              event.currentTarget.querySelector("summary")?.focus();
            }
          }}>
          <summary aria-label="Segmentos em Soluções"><ChevronDown size={15} aria-hidden="true"/></summary>
          <div className="solutions-popover" onClick={event=>{
            if ((event.target as HTMLElement).closest("a") && solutionsMenu.current) solutionsMenu.current.open = false;
          }}>{segmentLinks}</div>
        </details>
      </div>;
    });
  }
  return <header className="site-header"><div className="site-bar">
    <Link prefetch={false} href="/" className="site-brand" aria-label="Saints, início"><Signature chromeMark={chromeMark} symbolOnly={chromeMark}/></Link>
    <nav aria-label="Navegação principal">{navigationItems(false)}</nav>
    <div className="header-actions"><Link prefetch={false} className="ai-link" href="/features#saints-ai"><Sparkles size={14}/>Saints IA</Link><Link prefetch={false} className="login" href="/login">Entrar</Link>
    <Link prefetch={false} className="button primary" href="/register">Criar conta</Link></div>
    <details className="mobile-menu" ref={menu} onKeyDown={event=>{if(event.key==="Escape" && menu.current){menu.current.open=false;menu.current.querySelector("summary")?.focus();}}}>
      <summary aria-label="Menu de navegação"><Menu size={22}/></summary><nav aria-label="Navegação móvel" onClick={event=>{
        const link=(event.target as HTMLElement).closest("a");
        if(link && menu.current){menu.current.open=false;}
      }}>{navigationItems(true)}<Link prefetch={false} href="/features#saints-ai">Saints IA</Link><Link prefetch={false} href="/help">Ajuda</Link><Link prefetch={false} href="/login">Entrar</Link></nav>
    </details></div></header>;
}
