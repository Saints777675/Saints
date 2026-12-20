import { type ReactNode } from "react";
import { loadWorkspace } from "@/lib/auth";
import { WorkspaceFrame } from "@/features/workspace/Frame";
import { WorkspaceToolsProvider } from "@/features/workspace/WorkspaceTools";
import { currentWorkspace } from "@/server/modules/organizations/experience";
import { listOrganizations } from "@/server/modules/organizations/access";

export const dynamic = "force-dynamic";

export default async function Layout({ children }: { children: ReactNode }) {
  const { workspace } = await loadWorkspace();
  const memberships = await listOrganizations(true).catch(() => []);
  const organizations = memberships.filter(item => item.segment === "estetica_automotiva");
  const active = (await currentWorkspace(undefined, organizations)) ?? organizations[0];

  return (
    <WorkspaceToolsProvider choices={organizations} initial={active?.id}>
      <WorkspaceFrame name={active?.name ?? workspace?.name ?? "Studio Prime Detailing"} displayName={workspace?.display_name}>
        {children}
      </WorkspaceFrame>
    </WorkspaceToolsProvider>
  );
}
