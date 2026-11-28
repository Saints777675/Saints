import Link from "next/link";
import { PublicFrame } from "@/components/layout/PublicFrame";
import { PlanComparison } from "@/features/public/PlanComparison";
import { canIndex, siteOrigin } from "@/config/site";
export function generateMetadata(){
 const origin=siteOrigin();
 return {title:"Planos · Saints",description:"Compare os cinco planos ilustrativos da Saints.",robots:{index:canIndex(),follow:canIndex()},alternates:origin?{canonical:origin+"/pricing"}:undefined};
}
export default function Page(){return <PublicFrame title="Planos Saints"><PlanComparison/><div className="sa-links"><Link prefetch={false} href="/demo/plans">Ver exemplo no workspace</Link></div></PublicFrame>;}
