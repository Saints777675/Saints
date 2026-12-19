import { cookies } from "next/headers";
import { SectionPage } from "@/features/workspace/SectionPage";
import { OfferComposer } from "@/features/assistant/OfferComposer";
import { OperationalAssistantPanel } from "@/features/assistant/OperationalAssistantPanel";
import { offerChoices,openOffer } from "@/server/modules/crm/workflow";
import { z } from "zod";
import { GeminiChat } from "@/features/assistant/GeminiChat";
import { WorkspaceActions } from "@/features/assistant/WorkspaceActions";
import { geminiTransport } from "@/server/modules/assistant/gemini-gateway";
import { requireUser } from "@/lib/auth";
import { listOrganizations } from "@/server/modules/organizations/access";
import { workspacePath } from "@/features/workspace/command-catalog";
export default async function Page({params,searchParams}:{params:Promise<{section:string}>;searchParams:Promise<{offer?:string;organization?:string;page?:string;conversationId?:string}>}){
 const [{section},{offer,organization,page,conversationId}]=await Promise.all([params,searchParams]);
 if(section==="assistant"){
  const [choices,memberships,{user},cookieStore]=await Promise.all([
   offerChoices().catch(()=>null),
   listOrganizations(true).catch(()=>[]),
   requireUser(),
   cookies(),
  ]);
  const selectedCookie=cookieStore.get("saints-active-workspace")?.value;
  const activeWorkspace=
   (organization?memberships.find(item=>item.id===organization):undefined) ??
   (selectedCookie?memberships.find(item=>item.id===selectedCookie):undefined) ??
   memberships.find(item=>item.segment==="estetica_automotiva"&&item.role==="owner") ??
   memberships.find(item=>item.role==="owner") ??
   memberships[0];
  const selection=z.tuple([z.uuid(),z.uuid(),z.uuid()]).safeParse(typeof offer==="string"?offer.split(":"):[]);
  let selected:string|undefined;
  if(choices&&selection.success){
   const [org,model,opportunity]=selection.data;
   if(choices.some(item=>item.org===org&&item.crm_id===model&&item.id===opportunity)){
    selected=selection.data.join(":");
   }else{
    const target=await openOffer({org,model,opportunity},true).catch(()=>null);
    if(target){
     choices.unshift({org,crm_id:model,id:opportunity,title:target.title,workspace:"Modelo selecionado"});
     selected=selection.data.join(":");
    }
   }
  }
  const contextual=offer!==undefined;
  const composer=choices?<OfferComposer key={selected??"sem-selecao"} choices={choices} selected={selected} unavailable={contextual&&!selected}/>:<p role="status">Os orçamentos para preparar propostas estão indisponíveis.</p>;
  const operational=activeWorkspace?<OperationalAssistantPanel
   key={activeWorkspace.id}
   organizationId={activeWorkspace.id}
   organizationName={activeWorkspace.name}
   segment={activeWorkspace.segment??"geral"}
   role={activeWorkspace.role}
   screen="assistant"
   variant="page"
  />:null;
  return <GeminiChat key={user.id} accountId={user.id} offer={composer} actions={<WorkspaceActions choices={choices??[]}/>}
   operational={operational} backHref={workspacePath("/app",activeWorkspace?.id)}
   contextual={contextual} transport={geminiTransport()??"local"}/>;
 }
 return <SectionPage demo={false} section={section} organization={organization} page={page} conversationId={conversationId}/>;
}
