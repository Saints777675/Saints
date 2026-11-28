import { PublicDestination,publicMetadata } from "@/features/public/PublicDestination";
export const generateMetadata = () => publicMetadata("solutions","Soluções por segmento","Conheça exemplos para prestadores, agências e pequenas empresas.");
export default function Page(){return <PublicDestination page="solutions" title="Soluções por segmento" description="Conheça exemplos para prestadores, agências e pequenas empresas."/>;}
