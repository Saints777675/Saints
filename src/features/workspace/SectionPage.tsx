import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { allowedSubview, tools, upcomingDescriptions } from "./catalog";
import { workspacePath } from "./command-catalog";
import { Assistant } from "@/features/assistant/Assistant";
import { CrmEntry } from "@/features/crm/CrmEntry";
import { SavedCrm } from "@/features/crm/SavedCrm";
import { Administration, Automations, Sales, Support } from "@/features/operations/Operations";
import { PlanComparison } from "@/features/public/PlanComparison";
import { Feedback } from "./Feedback";
import { Settings } from "./Settings";
const sections={automations:Automations,support:Support,sales:Sales,administration:Administration};
export function SectionPage({section,demo,view,organization,page,opportunity,start}:{section:string;demo:boolean;view?:string;organization?:string;page?:string;opportunity?:string;start?:boolean}){
 if(!section || !tools.some(([,key])=>key===section)) notFound();
 if(section==="crm"){
   if((demo&&view===undefined)||view==="new"||view==="templates")return <CrmEntry demo={demo} view={view} organization={organization}/>;
   if(demo)notFound();
   return <SavedCrm organization={organization} record={view==="saved"?undefined:view} page={page} opportunity={opportunity} start={start} catalog={view===undefined}/>;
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
 if(section==="help") return <><h1>Ajuda</h1><p>Encontre seu primeiro orçamento, organize os retornos e veja como preparar propostas.</p><div className="sa-links"><Link prefetch={false} href={(demo?"/demo":"/app")+"/assistant"}>Abrir Saints IA</Link><Link prefetch={false} href="/how-it-works">Como funciona</Link><Link prefetch={false} href="/help">Perguntas frequentes</Link></div></>;
 if (demo) {
   const Component = sections[section as keyof typeof sections];
   return <Component view={view}/>;
 }
 if (section === "automations" || section === "support") {
   if (view) redirect(workspacePath(`/app/${section}`, organization));
   return <>
     <h1>{section === "automations" ? "Automações" : "Atendimento"}</h1>
     <p><span className="workspace-nav-status">Em breve</span></p>
     <p>{upcomingDescriptions[section]}</p>
   </>;
 }
 if (section === "administration") redirect(workspacePath("/app/administration/documents", organization));
 if (section === "sales") redirect(workspacePath("/app/sales/leads", organization));
 notFound();
}
