import Link from "next/link";
import "@/styles/workspace.css";
import { Signature } from "@/components/layout/Signature";
import { AssistantQuickLauncher } from "@/features/assistant/AssistantQuickLauncher";
import { WorkspaceNav, WorkspaceBreadcrumbs } from "./WorkspaceNav";
import { WorkspaceToolbar, WorkspaceTitle, WorkspaceAccountLink } from "./WorkspaceTools";
import type { ReactNode } from "react";

export function WorkspaceFrame({ children, name, displayName }: { children: ReactNode; name: string; displayName?: string }) {
  return <div className="workspace">
    <a className="skip" href="#workspace-content">Ir para o conteúdo</a>
    <aside>
      <Link prefetch={false} href="/" aria-label="Saints, início"><Signature chromeMark/></Link>
      <WorkspaceNav/>
    </aside>
    <div className="workspace-body">
      <header>
        <div className="workspace-heading workspace-heading-private">
          <span>Estética Automotiva · Demonstração</span>
          <WorkspaceTitle fallback={name}/>
          <WorkspaceBreadcrumbs/>
        </div>
        <div className="workspace-account">
          <AssistantQuickLauncher/>
          <WorkspaceToolbar/>
          {displayName && <WorkspaceAccountLink displayName={displayName}/>}
        </div>
      </header>
      <main id="workspace-content">{children}</main>
    </div>
  </div>;
}
