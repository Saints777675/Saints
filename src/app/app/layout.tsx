import { type ReactNode } from "react";
import { redirect } from "next/navigation";
import { loadWorkspace } from "@/lib/auth";
import { WorkspaceFrame } from "@/features/workspace/Frame";
import { WorkspaceToolsProvider } from "@/features/workspace/WorkspaceTools";
import { currentWorkspace } from "@/server/modules/organizations/experience";
import { listOrganizations } from "@/server/modules/organizations/access";
export const dynamic = "force-dynamic";
export default async function Layout({children}:{children:ReactNode}){
 const { workspace } = await loadWorkspace();
 if (!workspace) redirect("/onboarding");
 const organizations = await listOrganizations(true).catch(()=>[]);
 const active = await currentWorkspace(undefined,organizations);
 return <WorkspaceToolsProvider choices={organizations} initial={active?.id}>
   <WorkspaceFrame name={active?.name??workspace.name} displayName={workspace.display_name} demo={false}>{children}</WorkspaceFrame>
 </WorkspaceToolsProvider>;
}
