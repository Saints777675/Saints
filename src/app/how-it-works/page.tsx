import { PublicDestination,publicMetadata } from "@/features/public/PublicDestination";
export const generateMetadata = () => publicMetadata("how-it-works","Como funciona","Explore os passos para começar a usar a Saints.");
export default function Page(){return <PublicDestination page="how-it-works" title="Como funciona" description="Explore os passos para começar a usar a Saints."/>;}
