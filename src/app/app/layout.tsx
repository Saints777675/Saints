import { type ReactNode } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PublicFrame } from "@/components/layout/PublicFrame";
import { SignOutForm } from "@/features/account/SignOutForm";
import { WorkspaceFrame } from "@/features/workspace/Frame";
import { SaintsStudioAccess } from "@/features/workspace/StudioAccess";
import { WorkspaceToolsProvider } from "@/features/workspace/WorkspaceTools";
import { isOpenStudioMode, loadWorkspace } from "@/lib/auth";
import { listOrganizations } from "@/server/modules/organizations/access";
import { currentWorkspace } from "@/server/modules/organizations/experience";
import { isSaintsOperator } from "@/server/modules/organizations/studio-access";

export const dynamic = "force-dynamic";

export default async function Layout({ children }: { children: ReactNode }) {
  const openAccess = isOpenStudioMode();
  const [{ workspace }, memberships, currentPage] = await Promise.all([
    loadWorkspace(),
    listOrganizations(true).catch(() => []),
    headers().then(value => value.get("x-saints-page")),
  ]);
  const organizations = memberships.filter(item => item.segment === "estetica_automotiva");
  const active = await currentWorkspace(undefined, organizations);

  if (!active) {
    if (memberships.length > 0 && currentPage === "/app/assistant") {
      const fallback = memberships.find(item => item.role === "owner") ?? memberships[0];
      return <WorkspaceToolsProvider choices={memberships} initial={fallback.id}>
        <WorkspaceFrame name={fallback.name} displayName={workspace?.display_name} openAccess={openAccess}>
          {children}
        </WorkspaceFrame>
      </WorkspaceToolsProvider>;
    }
    const operator = await isSaintsOperator();
    if (operator && currentPage === "/app/pilot") return <PublicFrame title="Equipe Saints">{children}</PublicFrame>;
    if (!workspace && !memberships.length && !operator) redirect("/onboarding");
    return <PublicFrame title="Estética Automotiva">
      {operator
        ? <>
            <Link className="button secondary" href="/app/pilot">Dados do piloto</Link>
            <SaintsStudioAccess />
            {memberships.length > 0 && <ul>{memberships.map(item => <li key={item.id}>{item.name} · <code>{item.id}</code></li>)}</ul>}
          </>
        : <p role="alert">Não foi possível abrir seu estúdio neste ambiente. Verifique a configuração do banco e tente novamente.</p>}
      {!openAccess && <SignOutForm />}
    </PublicFrame>;
  }

  const providerChoices = currentPage === "/app/assistant" && memberships.length > organizations.length ? memberships : organizations;
  return <WorkspaceToolsProvider choices={providerChoices} initial={active.id}>
    <WorkspaceFrame name={active.name} displayName={workspace?.display_name} openAccess={openAccess}>
      {children}
    </WorkspaceFrame>
  </WorkspaceToolsProvider>;
}
