import { PublicDestination,publicMetadata } from "@/features/public/PublicDestination";
export const generateMetadata = () => publicMetadata("help","Ajuda e perguntas frequentes","Consulte respostas sobre contas, workspace e planos.");
export default function Page(){return <PublicDestination page="help" title="Ajuda e perguntas frequentes" description="Consulte respostas sobre contas, workspace e planos."/>;}
