import Link from "next/link";
import { Crm } from "./Crm";
import { listOrganizations } from "@/server/modules/organizations/access";
import { currentWorkspace } from "@/server/modules/organizations/experience";
import { notFound } from "next/navigation";

export async function CrmEntry({demo,view,organization}:{demo:boolean;view?:"new"|"templates";organization?:string}){
  if(demo) return <Crm demo view={view}/>;
  let organizations: Awaited<ReturnType<typeof listOrganizations>>;
  try {
    organizations = await listOrganizations();
  } catch {
    return <p role="status">O armazenamento de modelos está temporariamente indisponível. Tente novamente em instantes.</p>;
  }
  if (organizations.length === 0) return <p>Configure um workspace para começar a salvar modelos. <Link href="/onboarding" prefetch={false}>Configurar workspace</Link></p>;
  const active = await currentWorkspace(organization,organizations).catch(()=>undefined);
  if (!active) notFound();
  return <Crm key={active.id} organizations={[active]} view={view}/>;
}
