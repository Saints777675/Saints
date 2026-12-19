import { type ReactNode } from "react";
import { redirect } from "next/navigation";
import { loadWorkspace } from "@/lib/auth";
import { WorkspaceFrame } from "@/features/workspace/Frame";
import { WorkspaceToolsProvider } from "@/features/workspace/WorkspaceTools";
import { currentWorkspace } from "@/server/modules/organizations/experience";
import { listOrganizations } from "@/server/modules/organizations/access";
import { headers } from "next/headers";
import Link from "next/link";
import { SignOutForm } from "@/features/account/SignOutForm";
import { isSaintsOperator } from "@/server/modules/organizations/studio-access";
import { SaintsStudioAccess } from "@/features/workspace/StudioAccess";
import { PublicFrame } from "@/components/layout/PublicFrame";
export const dynamic = "force-dynamic";
export default async function Layout({children}:{children:ReactNode}){
 const { workspace } = await loadWorkspace();
 const memberships = await listOrganizations(true).catch(()=>[]);
 const organizations = memberships.filter(item=>item.segment==="estetica_automotiva");
 const active = await currentWorkspace(undefined,organizations);
 if (!active) {
   const operator = await isSaintsOperator();
   if (operator && (await headers()).get("x-saints-page")==="/app/pilot") return <PublicFrame title="Equipe Saints">{children}</PublicFrame>;
   if (!workspace && !memberships.length && !operator) redirect("/onboarding");
   return <PublicFrame title="Estética Automotiva">
     {operator?<><Link className="button secondary" href="/app/pilot">Dados do piloto</Link><SaintsStudioAccess/>
       {memberships.length>0&&<ul>{memberships.map(item=><li key={item.id}>{item.name} · <code>{item.id}</code></li>)}</ul>}</>
       :<p>Seu estúdio aparece aqui quando a equipe Saints ativar o acesso ou você aceitar o convite de um estúdio.</p>}
     <SignOutForm/>
   </PublicFrame>;
 }
 return <WorkspaceToolsProvider choices={organizations} initial={active?.id}>
   <WorkspaceFrame name={active.name} displayName={workspace?.display_name}>{children}</WorkspaceFrame>
 </WorkspaceToolsProvider>;
}
