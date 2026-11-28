import { PublicDestination,publicMetadata } from "@/features/public/PublicDestination";
export const generateMetadata = () => publicMetadata("platform","Plataforma","Organize atendimento, CRM e automações no workspace Saints.");
export default function Page(){return <PublicDestination page="platform" title="Plataforma" description="Organize atendimento, CRM e automações no workspace Saints."/>;}
