import { SectionPage } from "@/features/workspace/SectionPage";
import { Assistant } from "@/features/assistant/Assistant";
import { OfferComposer } from "@/features/assistant/OfferComposer";
import { offerChoices,openOffer } from "@/server/modules/crm/workflow";
import { z } from "zod";
export default async function Page({params,searchParams}:{params:Promise<{section:string}>;searchParams:Promise<{offer?:string}>}){
 const [{section},{offer}]=await Promise.all([params,searchParams]);
 if(section==="assistant"){
  const choices=await offerChoices().catch(()=>null);
  const selection=z.tuple([z.uuid(),z.uuid(),z.uuid()]).safeParse(typeof offer==="string"?offer.split(":"):[]);
  const selected=selection.success?selection.data.join(":"):undefined;
  if(choices&&selection.success){
   const [org,model,opportunity]=selection.data;
   if(!choices.some(item=>item.org===org&&item.crm_id===model&&item.id===opportunity)){
    const target=await openOffer({org,model,opportunity},true).catch(()=>null);
    if(target)choices.unshift({org,crm_id:model,id:opportunity,title:target.title,workspace:"Modelo selecionado"});
   }
  }
  return <><Assistant server/>{choices?<OfferComposer choices={choices} selected={selected}/>:<p role="status">O catálogo para ofertas está indisponível.</p>}</>;
 }
 return <SectionPage demo={false} section={section}/>;
}
