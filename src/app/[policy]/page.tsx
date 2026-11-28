import { notFound } from "next/navigation";
import { PublicFrame } from "@/components/layout/PublicFrame";
import { CookieControls } from "@/features/public/CookieControls";
import { policies } from "@/features/public/policies";
import { canIndex,siteOrigin } from "@/config/site";
type Props={params:Promise<{policy:string}>};
const lookup=(slug:string)=>Object.hasOwn(policies,slug)?policies[slug as keyof typeof policies]:undefined;
export function generateStaticParams(){return Object.keys(policies).map(policy=>({policy}));}
export const dynamicParams=false;
export async function generateMetadata({params}:Props){
 const {policy}=await params,data=lookup(policy),origin=siteOrigin();
 if(!data)return {};
 return {title:data.title+" · Saints",description:"Minuta para revisão dos documentos da Saints.",robots:{index:canIndex(),follow:canIndex()},alternates:origin?{canonical:origin+"/"+policy}:undefined};
}
export default async function Page({params}:Props){
 const {policy}=await params,data=lookup(policy);
 if(!data)notFound();
 return <PublicFrame title={data.title}><p>Minuta da versão demonstrativa. Sujeita à revisão jurídica antes do lançamento comercial.</p>
 {data.sections.map(([title,description])=><section className="sa-card" key={title}><h2>{title}</h2><p>{description}</p></section>)}
 {policy==="cookies"&&<CookieControls/>}</PublicFrame>;
}
