import { type ReactNode } from "react";
import { redirect } from "next/navigation";
import { loadWorkspace } from "@/lib/auth";
import { WorkspaceFrame } from "@/features/workspace/Frame";
export const dynamic = "force-dynamic";
export default async function Layout({children}:{children:ReactNode}){
 const { workspace } = await loadWorkspace();
 if (!workspace) redirect("/onboarding");
 return <WorkspaceFrame name={workspace.name} displayName={workspace.display_name} demo={false}>{children}</WorkspaceFrame>;
}
