"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Bot, CalendarDays, ClipboardList, Gauge, Settings, Users } from "lucide-react";
import { useWorkspaceNavigation } from "./WorkspaceTools";
import { canOpenWorkspaceSettings, segmentNavigation, workspacePath } from "./command-catalog";

const segmentIcons = [Gauge, CalendarDays, ClipboardList, Users, Bot, Settings] as const;

function Menu({ label, close }: { label: string; close?: () => void }) {
  const active = useWorkspaceNavigation()?.active;
  const pathname = usePathname();
  const router = useRouter();
  const [optimisticNav, setOptimisticNav] = useState<{ target: string; from: string } | null>(null);
  const optimisticBase = optimisticNav && optimisticNav.from === pathname ? optimisticNav.target : null;

  if (!active) return null;
  const items = segmentNavigation[active.segment ?? "estetica_automotiva"];
  return <nav aria-label={label} className="workspace-nav-group">
    {items.map(([name, href], index) => {
      if (href === "/app/settings/workspace" && !canOpenWorkspaceSettings(active)) return null;
      const base = href.split("?", 1)[0];
      const target = workspacePath(href, active.id);
      const current = optimisticBase
        ? optimisticBase === base
        : base === pathname
          || (href === "/app/settings/workspace" && pathname === "/app/settings")
          || (href === "/app/assistant" && pathname.startsWith("/app/assistant/"));
      const Icon = segmentIcons[index];
      return <div key={href} className={current ? "workspace-nav-active" : undefined}>
        <Link
          prefetch={true}
          href={target}
          aria-current={current ? "page" : undefined}
          onMouseEnter={() => router.prefetch(target)}
          onFocus={() => router.prefetch(target)}
          onClick={() => {
            setOptimisticNav({ target: base, from: pathname });
            close?.();
          }}
        >
          <Icon aria-hidden="true" size={16}/>{name}
        </Link>
      </div>;
    })}
  </nav>;
}

export function WorkspaceNav() {
  const mobile = useRef<HTMLDetailsElement>(null);
  return <>
    <details className="workspace-menu" open><summary aria-label="Menu do estúdio" title="Menu do estúdio"><span className="sr-only">Menu do estúdio</span></summary><Menu label="Workspace"/></details>
    <details className="workspace-mobile-menu" ref={mobile} onKeyDown={event => {
      if (event.key === "Escape" && mobile.current?.open) {
        mobile.current.open = false;
        mobile.current.querySelector("summary")?.focus();
      }
    }}>
      <summary aria-label="Menu do estúdio" title="Menu do estúdio"><span className="sr-only">Menu do estúdio</span></summary>
      <Menu label="Workspace móvel" close={() => { if (mobile.current) mobile.current.open = false; }}/>
    </details>
  </>;
}

export function WorkspaceBreadcrumbs() {
  const pathname = usePathname();
  const active = useWorkspaceNavigation()?.active;
  if (!active || pathname === "/app") return null;
  const items = segmentNavigation[active.segment ?? "estetica_automotiva"];
  const label = items.find(([, href]) => href.split("?", 1)[0] === pathname)?.[0];
  return label ? <nav aria-label="Caminho" className="workspace-breadcrumb">
    <Link prefetch={false} href={workspacePath("/app", active.id)}>Hoje</Link><span aria-hidden="true">/</span><span aria-current="page">{label}</span>
  </nav> : null;
}
