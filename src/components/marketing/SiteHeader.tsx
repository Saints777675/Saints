"use client";
import { useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, Sparkles } from "lucide-react";
import { navigation } from "@/config/landing";
import { Signature } from "@/components/layout/Signature";
export function SiteHeader() {
  const menu = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();
  const isHome = pathname === "/";
  const items = navigation.map(([label,url])=><Link prefetch={false} href={url} key={url} aria-current={pathname===url?"page":undefined}>{label}</Link>);
  return <header className="site-header"><div className="site-bar">
    <Link prefetch={false} href="/" className="site-brand" aria-label="Saints, início"><Signature chromeMark={isHome} symbolOnly={isHome}/></Link>
    <nav aria-label="Navegação principal">{items}</nav>
    <div className="header-actions"><Link prefetch={false} className="ai-link" href="/features#saints-ai"><Sparkles size={14}/>Saints IA</Link><Link prefetch={false} className="login" href="/login">Entrar</Link>
    <Link prefetch={false} className="button primary" href="/register">Criar conta</Link></div>
    <details className="mobile-menu" ref={menu} onKeyDown={event=>{if(event.key==="Escape" && menu.current){menu.current.open=false;menu.current.querySelector("summary")?.focus();}}}>
      <summary aria-label="Menu de navegação"><Menu size={22}/></summary><nav aria-label="Navegação móvel" onClick={event=>{
        const link=(event.target as HTMLElement).closest("a");
        if(link && menu.current){menu.current.open=false;}
      }}>{items}<Link prefetch={false} href="/features#saints-ai">Saints IA</Link><Link prefetch={false} href="/help">Ajuda</Link><Link prefetch={false} href="/login">Entrar</Link></nav>
    </details></div></header>;
}
