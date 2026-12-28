import Link from "next/link";
import "@/styles/workspace.css";
import { Signature } from "@/components/layout/Signature";
import { SignOutForm } from "@/features/account/SignOutForm";
import { AssistantQuickLauncher } from "@/features/assistant/AssistantQuickLauncher";
import { WorkspaceNav, WorkspaceBreadcrumbs } from "./WorkspaceNav";
import { WorkspaceToolbar, WorkspaceTitle, WorkspaceAccountLink, WorkspaceSignOut } from "./WorkspaceTools";
import type { ReactNode } from "react";

export function WorkspaceFrame({ children, name, displayName, openAccess = false }: {
  children: ReactNode;
  name: string;
  displayName?: string;
  openAccess?: boolean;
}) {
  return <div className="workspace">
    <a className="skip" href="#workspace-content">Ir para o conteúdo</a>
    <aside>
      <Link prefetch={false} href="/" aria-label="Saints, início"><Signature chromeMark /></Link>
      <WorkspaceNav />
    </aside>
    <div className="workspace-body">
      <header>
        <div className="workspace-heading workspace-heading-private">
          <span>{openAccess ? "Estética Automotiva · Demonstração" : "Seu estúdio"}</span>
          <WorkspaceTitle fallback={name} />
          <WorkspaceBreadcrumbs />
        </div>
        <div className="workspace-account">
          <AssistantQuickLauncher />
          <WorkspaceToolbar />
          {displayName && <WorkspaceAccountLink displayName={displayName} />}
          {!openAccess && <WorkspaceSignOut><SignOutForm /></WorkspaceSignOut>}
        </div>
      </header>
      <main id="workspace-content">{children}</main>
    </div>
  </div>;
}
