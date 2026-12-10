import { PublicDestination,publicMetadata } from "@/features/public/PublicDestination";
const description = "Acompanhe orçamentos, retornos e propostas no workspace da Saints.";
export const generateMetadata = () => publicMetadata("platform","Plataforma",description);
export default function Page(){return <PublicDestination page="platform" title="Plataforma" description={description}/>;}
