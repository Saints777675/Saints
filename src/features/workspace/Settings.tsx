import { CheckCircle2 } from "lucide-react";
import { forbidden, notFound } from "next/navigation";
import { automotiveSegment, workspaceResourceLabels } from "@/config/segments";
import { ApiError } from "@/server/core/api";
import { readCatalogSettings } from "@/server/modules/organizations/catalog";
import { currentWorkspace } from "@/server/modules/organizations/experience";
import { StudioCatalogSettings } from "./StudioCatalogSettings";

export async function Settings({ demo, view, organization }: { demo: boolean; view?: string; organization?: string }) {
  if (demo || (view && view !== "workspace")) notFound();
  const active = await currentWorkspace(organization).catch(error => {
    if (error instanceof ApiError && error.code === "not_found") notFound();
    throw error;
  });
  if (!active?.segment || active.role !== "owner") forbidden();
  const catalog = await readCatalogSettings(active.id).catch(() => null);
  return <div className="studio-settings">
    <header className="studio-settings-heading">
      <h1>Configurações</h1>
      <p className="studio-segment">
        <CheckCircle2 size={16} aria-hidden="true"/>
        <span>Segmento ativo</span>
        <strong>{automotiveSegment.name}</strong>
      </p>
    </header>
    <StudioCatalogSettings
      key={active.id}
      organization={active.id}
      initial={catalog}
      resource={workspaceResourceLabels[active.segment]}
    />
  </div>;
}
