import { PublicDestination,publicMetadata } from "@/features/public/PublicDestination";
export const generateMetadata = () => publicMetadata("features","Recursos da Saints","Veja o estágio de cada recurso da plataforma.");
export default function Page(){return <PublicDestination page="features" title="Recursos da Saints" description="Veja o estágio de cada recurso da plataforma."/>;}
