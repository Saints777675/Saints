"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { currentWorkspace } from "@/server/modules/organizations/experience";
import { organizationAccess } from "@/server/modules/organizations/access";
import { normalizeWhatsApp } from "@/features/capture/contracts";

const profile = z.object({
  business_name:z.string().trim().min(2).max(100),
  hours:z.string().trim().max(300),
  services:z.string().trim().max(2000),
  payment:z.string().trim().max(500),
  location: z.string().trim().max(300).optional(),
  whatsapp_number: z.string().trim().max(40).optional(),
  whatsapp_message: z.string().trim().max(240).optional(),
});

export async function saveBusinessProfile(organization:string, _previous:string, form:FormData):Promise<string> {
  const checked=profile.safeParse(Object.fromEntries(form));
  if (!checked.success) return "Confira o nome do negócio e o tamanho dos campos.";
  const number = checked.data.whatsapp_number;
  const normalized = typeof number === "string" ? normalizeWhatsApp(number) : undefined;
  if (typeof number === "string" && normalized === undefined) return "Informe o WhatsApp com +, código do país e número.";
  const values = normalized === undefined ? checked.data : { ...checked.data, whatsapp_number: normalized };
  try {
    const active=await currentWorkspace(organization);
    if (!active || !["owner","admin"].includes(active.role)) return "Você não tem permissão para editar os dados desta empresa.";
    const {client}=await organizationAccess(organization,"write");
    const table=client.from("organization_business_profiles");
    const update=await table.update(values).eq("organization_id",organization).select("organization_id").maybeSingle();
    if (update.error) throw update.error;
    if (!update.data) {
      const insert=await table.insert({organization_id:organization,...values});
      if (insert.error?.code==="23505") return "Os dados foram alterados em outra sessão. Recarregue a página e confira antes de salvar novamente.";
      if (insert.error) throw insert.error;
    }
    revalidatePath("/app/settings");
    revalidatePath("/app/settings/workspace");
    return "Dados da empresa salvos.";
  } catch {
    return "Não foi possível salvar os dados da empresa. Tente novamente mais tarde.";
  }
}
