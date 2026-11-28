import { notFound } from "next/navigation";
import { SavedCrm } from "@/features/crm/SavedCrm";
import { crmParts } from "@/features/crm/saved-navigation";
type Props={params:Promise<{crmId:string;part:string}>;searchParams:Promise<{organization?:string}>};
export default async function Page({params,searchParams}:Props){
  const [{crmId,part},{organization}]=await Promise.all([params,searchParams]);
  const selected=crmParts.find(([,key])=>key===part);
  if(!selected)notFound();
  return <SavedCrm organization={organization} record={crmId} part={selected[1]}/>;
}
