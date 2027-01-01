"use client";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { Bot, CalendarDays, ClipboardList, Gauge, Settings, Users } from "lucide-react";
import { useWorkspaceNavigation } from "./WorkspaceTools";
import { canOpenWorkspaceSettings, segmentNavigation, workspacePath } from "./command-catalog";

const segmentIcons = [Gauge, CalendarDays, ClipboardList, Users, Bot, Settings] as const;

function NavigationProgress() {
  const { pending } = useLinkStatus();
  return <>
    <span className="workspace-nav-progress" data-pending={pending} aria-hidden="true" />
    <span className="sr-only" role="status">{pending ? "Abrindo seção…" : ""}</span>
  </>;
}

function Menu({ label, close }: { label: string; close?: () => void }) {
  const active = useWorkspaceNavigation()?.active;
  const pathname = usePathname();
  if (!active) return null;
  const items = segmentNavigation[active.segment ?? "estetica_automotiva"];
  return <nav aria-label={label} className="workspace-nav-group">
    {items.map(([name, href], index) => {
      if (href === "/app/settings/workspace" && !canOpenWorkspaceSettings(active)) return null;
      const base = href.split("?", 1)[0];
      const current = base === pathname
        || (href === "/app/settings/workspace" && pathname === "/app/settings")
        || (href === "/app/assistant" && pathname.startsWith("/app/assistant/"));
      const Icon = segmentIcons[index];
      return <div key={href} className={current ? "workspace-nav-active" : undefined}>
        <Link prefetch={false} href={workspacePath(href, active.id)} aria-current={current ? "page" : undefined} onClick={close}>
          <Icon aria-hidden="true" size={16}/>{name}<NavigationProgress />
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
