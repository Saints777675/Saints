"use server";
import { revalidatePath } from "next/cache";
import { ApiError } from "@/server/core/api";
import { saveOpportunity } from "@/server/modules/crm/opportunities";

export async function submitOpportunity(organization:string, crm:string, id:string|undefined, revision:number|undefined, _state:string, form:FormData) {
  try {
    await saveOpportunity(organization,crm,{
      title:form.get("title"), contact:form.get("contact"), stage:form.get("stage"),
      next_contact:form.get("next_contact") || null,
    },id && revision ? {id,revision} : undefined);
  } catch(error) {
    if(error instanceof ApiError) {
      if(error.code==="conflict") return "A oportunidade foi alterada. Recarregue a página e tente novamente.";
      if(error.code==="invalid") return "Confira o título, o contato, a etapa e a data.";
      if(error.code==="forbidden" || error.code==="not_found") return "Esta oportunidade está indisponível para edição no workspace.";
    }
    return "Não foi possível salvar a oportunidade. Tente novamente.";
  }
  revalidatePath("/app");
  revalidatePath("/app/crm/"+crm);
  return "Oportunidade salva no workspace.";
}
