import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { forbidden,notFound } from "next/navigation";
import { SignOutForm } from "@/features/account/SignOutForm";
import { openStudioAccessEnabled } from "@/config/environment";
import { automotiveSegment,workspaceResourceLabels } from "@/config/segments";
import { ApiError } from "@/server/core/api";
import { readCatalogSettings } from "@/server/modules/organizations/catalog";
import { currentWorkspace } from "@/server/modules/organizations/experience";
import { isSaintsOperator,readStudioTeam } from "@/server/modules/organizations/studio-access";
import { SaintsStudioAccess,StudioTeam } from "./StudioAccess";
import { StudioCatalogSettings } from "./StudioCatalogSettings";

export async function Settings({demo,view,organization}:{demo:boolean;view?:string;organization?:string}) {
  if(demo||(view&&view!=="workspace")) notFound();
  const active=await currentWorkspace(organization).catch(error=>{
    if(error instanceof ApiError&&error.code==="not_found") notFound();
    throw error;
  });
  if(!active?.segment||active.role!=="owner") forbidden();
  const [team,operator,catalog]=await Promise.all([
    readStudioTeam(active.id).catch(()=>null),isSaintsOperator(),readCatalogSettings(active.id).catch(()=>null),
  ]);
  return <div className="studio-settings">
    <header className="studio-settings-heading">
      <h1>Configurações</h1>
      <p className="studio-segment"><CheckCircle2 size={16} aria-hidden="true"/><span>Segmento ativo</span>
        <strong>{automotiveSegment.name}</strong></p>
    </header>
    <StudioCatalogSettings key={active.id} organization={active.id} initial={catalog} resource={workspaceResourceLabels[active.segment]}/>
    <StudioTeam key={`${active.id}-team`} organization={active.id} initial={team}/>
    {operator&&<><SaintsStudioAccess/><Link className="button secondary" href="/app/pilot">Dados do piloto</Link></>}
    {!openStudioAccessEnabled() && <footer className="essential-business-footer">
      <Link prefetch={false} href="/forgot-password">Alterar senha</Link>
      <SignOutForm/>
    </footer>}
  </div>;
}
