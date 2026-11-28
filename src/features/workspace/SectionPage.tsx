import Link from "next/link";
import { notFound } from "next/navigation";
import { allowedSubview,tools } from "./catalog";
import { Assistant } from "@/features/assistant/Assistant";
import { CrmEntry } from "@/features/crm/CrmEntry";
import { SavedCrm } from "@/features/crm/SavedCrm";
import { Administration, Automations, Sales, Support } from "@/features/operations/Operations";
import { PlanComparison } from "@/features/public/PlanComparison";
import { Feedback } from "./Feedback";
import { Settings } from "./Settings";
const sections={automations:Automations,support:Support,sales:Sales,administration:Administration};
export function SectionPage({section,demo,view,organization,page,opportunity}:{section:string;demo:boolean;view?:string;organization?:string;page?:string;opportunity?:string}){
 if(!section || !tools.some(([,key])=>key===section)) notFound();
 if(section==="crm"){
   if(view===undefined||view==="new"||view==="templates")return <CrmEntry demo={demo} view={view}/>;
   if(demo)notFound();
   return <SavedCrm organization={organization} record={view==="saved"?undefined:view} page={page} opportunity={opportunity}/>;
 }
 if(section==="settings"){
   if(view&&!["profile","workspace","security","privacy","appearance"].includes(view))notFound();
   return <Settings demo={demo} view={view}/>;
 }
 if(section==="plans"){
   if(view&&view!=="compare")notFound();
   return <><h1>{view?"Comparação de planos":"Planos"}</h1><PlanComparison workspace={!view} demo={demo}/></>;
 }
 if(view&&!allowedSubview(section,view))notFound();
 if(section==="assistant")return <Assistant server={!demo}/>;
 if(section==="feedback") return <Feedback demo={demo}/>;
 if(section==="help") return <><h1>Ajuda</h1><p>Consulte a assistente demonstrativa ou veja as perguntas frequentes.</p><div className="sa-links"><Link prefetch={false} href={(demo?"/demo":"/app")+"/assistant"}>Abrir Saints AI</Link><Link prefetch={false} href="/help">Perguntas frequentes</Link></div></>;
 const Component=sections[section as keyof typeof sections];
 return <Component view={view}/>;
}
