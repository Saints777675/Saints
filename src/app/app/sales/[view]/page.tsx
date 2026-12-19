import { notFound } from "next/navigation";
import { CommercialPage } from "@/features/commercial/CommercialPage";
import { commercialViews, type CommercialView } from "@/features/commercial/contracts";

type Props={params:Promise<{view:string}>;searchParams:Promise<{organization?:string;id?:string;deal?:string;contact?:string;offer?:string;status?:string;mode?:string;page?:string;novo?:string;editar?:string}>};

export default async function SalesView({params,searchParams}:Props) {
  const [{view},{organization,id,deal,contact,offer,status,mode,page,novo,editar}]=await Promise.all([params,searchParams]);
  if (!commercialViews.some(item=>item===view&&item!=="documents")) notFound();
  const openOnly=view==="opportunities"&&!id&&status==="open";
  return <CommercialPage organization={organization} view={view as CommercialView} record={id} deal={deal} contact={contact} offer={offer==="1"} openOnly={openOnly}
    studioQuotes={mode==="quotes"?{status,page,novo,editar}:undefined}/>;
}
