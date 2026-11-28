"use server";
import { revalidatePath } from "next/cache";
import { ApiError } from "@/server/core/api";
import { openOffer, recordFollowUp, saveOffer } from "@/server/modules/crm/workflow";

export async function submitFollowUp(org:string,model:string,opportunity:string,revision:number,request:string,_state:string,form:FormData){
  const kind=form.get("kind");
  try{
    await recordFollowUp({org,model,opportunity},{kind,date:kind==="complete"||kind==="reschedule"?form.get("date")||null:null,note:form.get("note"),request,revision});
    revalidatePath("/app");
    revalidatePath("/app/crm/"+model);
    revalidatePath("/app/crm/"+model+"/pipeline");
    return "Histórico atualizado.";
  }catch(error){
    if(error instanceof ApiError&&error.code==="conflict")return "A oportunidade mudou. Atualize a página antes de repetir a ação.";
    if(error instanceof ApiError&&error.code==="invalid")return "Confira a ação, a data e a nota.";
    return "Não foi possível registrar a ação neste workspace.";
  }
}

export type OfferDraft = {
  target:{org:string;model:string;opportunity:string};
  opportunityTitle:string;
  title:string;scope:string;items:string;amount:string;expires:string;terms:string;
};
export type DraftState={draft?:OfferDraft;error?:string};

export async function prepareOffer(_state:DraftState,form:FormData):Promise<DraftState>{
  const choice=form.get("opportunity");
  if(typeof choice!=="string")return {error:"Escolha uma oportunidade."};
  const [org,model,opportunity]=choice.split(":");
  const target={org,model,opportunity};
  try {
    const details=await openOffer(target,true);
    const saved=details.offer;
    return {draft:{
      target,opportunityTitle:details.title,title:saved?.title??details.title.slice(0,120),
      scope:saved?.scope??"Serviço solicitado: "+details.title+".",items:saved?.items??"",amount:saved?(saved.amount_cents/100).toFixed(2):"",
      expires:saved?.expires_on??"",terms:saved?.terms??"",
    }};
  }catch{return {error:"A oportunidade está indisponível para preparar uma oferta."};}
}

export async function submitOffer(target:OfferDraft["target"],_state:string,form:FormData){
  if(form.get("confirmed")!=="on")return "Confirme a revisão da oferta antes de gravar.";
  const amount=String(form.get("amount")??"").trim();
  if(!/^\d{1,7}(?:[.,]\d{1,2})?$/.test(amount))return "Informe o valor em reais com até duas casas decimais.";
  const [units,fraction=""]=amount.replace(",",".").split(".");
  const cents=Number(units)*100+Number(fraction.padEnd(2,"0"));
  try{
    await saveOffer(target,{title:form.get("title"),scope:form.get("scope"),items:form.get("items"),
      amount_cents:cents,expires_on:form.get("expires"),terms:form.get("terms")});
    revalidatePath("/app/assistant");
    revalidatePath("/app/crm/"+target.model);
    return "Oferta salva no CRM.";
  }catch{return "Não foi possível salvar a oferta. Confira os campos e o acesso ao workspace.";}
}
