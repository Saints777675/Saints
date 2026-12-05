import { CommercialPage } from "@/features/commercial/CommercialPage";

export default async function DocumentsPage({searchParams}:{searchParams:Promise<{organization?:string;id?:string;deal?:string;contact?:string;offer?:string}>}) {
  const {organization,id,deal,contact,offer}=await searchParams;
  return <CommercialPage organization={organization} view="documents" record={id} deal={deal} contact={contact} offer={offer==="1"}/>;
}
