import { SectionPage } from "@/features/workspace/SectionPage";
import { Assistant } from "@/features/assistant/Assistant";
import { OfferComposer } from "@/features/assistant/OfferComposer";
import { offerChoices,openOffer } from "@/server/modules/crm/workflow";
import { z } from "zod";
import { GeminiChat } from "@/features/assistant/GeminiChat";
import { WorkspaceActions } from "@/features/assistant/WorkspaceActions";
import { geminiTransport } from "@/server/modules/assistant/gemini-gateway";
import { requireUser } from "@/lib/auth";
export default async function Page({params,searchParams}:{params:Promise<{section:string}>;searchParams:Promise<{offer?:string;organization?:string;page?:string}>}){
 const [{section},{offer,organization,page}]=await Promise.all([params,searchParams]);
 if(section==="assistant"){
  const choices=await offerChoices().catch(()=>null);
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
  const transport=geminiTransport();
  if(transport){
   const {user}=await requireUser();
   return <GeminiChat key={user.id} accountId={user.id} offer={composer} actions={<WorkspaceActions choices={choices??[]}/>} contextual={contextual} transport={transport}/>;
  }
  return <><Assistant server beforeChat={contextual?composer:undefined}/>{!contextual&&composer}</>;
 }
 return <SectionPage demo={false} section={section} organization={organization} page={page}/>;
}
