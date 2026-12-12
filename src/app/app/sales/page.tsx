import { CommercialPage } from "@/features/commercial/CommercialPage";

export default async function SalesPage({searchParams}:{searchParams:Promise<{organization?:string}>}) {
  const {organization}=await searchParams;
  return <CommercialPage organization={organization}/>;
}
