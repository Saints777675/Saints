"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ApiError } from "@/server/core/api";
import { saveOpportunity } from "@/server/modules/crm/opportunities";
import { listOrganizations } from "@/server/modules/organizations/access";
import { startBudgetModel } from "@/server/modules/crm/service";

export type OpportunityState = {savedId?:string; error?:string; conflict?:boolean};

export async function openBudgetForm(organization:string|undefined):Promise<string> {
  let target: string;
  try {
    const writable=(await listOrganizations()).filter(org=>org.role!=="viewer");
    const org=organization?writable.find(org=>org.id===organization):writable.find(org=>org.role==="owner")??writable[0];
    if(!org) return "Você precisa de acesso de edição a um espaço para cadastrar orçamentos.";
    const model=await startBudgetModel(org.id);
    target=`/app/crm/${model.id}?organization=${org.id}&novo=1#novo-orcamento`;
  } catch {
    return "Não foi possível abrir o formulário. Tente novamente.";
  }
  redirect(target);
}

export async function submitOpportunity(organization:string, crm:string, id:string|undefined, revision:number|undefined, previous:OpportunityState, form:FormData):Promise<OpportunityState> {
  let savedId: string;
  try {
    const saved=await saveOpportunity(organization,crm,{
      title:form.get("title"), contact:form.get("contact"), stage:form.get("stage"),
      next_contact:form.get("next_contact") || null,
    },id && revision ? {id,revision} : undefined, !id && typeof form.get("creation_request")==="string" ? String(form.get("creation_request")) : undefined);
    savedId=saved.id;
  } catch(error) {
    if(error instanceof ApiError) {
      if(error.code==="conflict") return {savedId:previous.savedId,error:"O pedido mudou desde que você abriu o formulário. Atualize os dados antes de tentar novamente.",conflict:true};
      if(error.code==="invalid") return {savedId:previous.savedId,error:"Confira o serviço, o contato, a etapa e a data."};
      if(error.code==="forbidden" || error.code==="not_found") return {savedId:previous.savedId,error:"Este pedido está indisponível para edição no seu espaço."};
    }
    return {savedId:previous.savedId,error:"Não foi possível salvar o orçamento. Tente novamente."};
  }
  revalidatePath("/app");
  revalidatePath("/app/crm/"+crm);
  revalidatePath("/app/crm/"+crm+"/pipeline");
  return {savedId};
}
