import Link from "next/link";
import { Crm } from "./Crm";
import { listOrganizations } from "@/server/modules/organizations/access";

export async function CrmEntry({demo,view}:{demo:boolean;view?:"new"|"templates"}){
  if(demo) return <Crm view={view}/>;
  let organizations: Awaited<ReturnType<typeof listOrganizations>>;
  try {
    organizations = await listOrganizations();
  } catch {
    return <><p role="status">O armazenamento de modelos está temporariamente indisponível.</p><div className="sa-links"><Link prefetch={false} href="/demo/crm">Abrir CRM demonstrativo</Link></div><Crm view={view}/></>;
  }
  return <Crm organizations={organizations} view={view}/>;
}
