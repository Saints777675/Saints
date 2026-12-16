"use server";

import { revalidatePath } from "next/cache";
import { currentWorkspace } from "@/server/modules/organizations/experience";
import { organizationAccess } from "@/server/modules/organizations/access";
import { businessProfileInput } from "./business-profile";

export async function saveBusinessProfile(organization: string, _previous: string, form: FormData): Promise<string> {
  const raw = Object.fromEntries(form) as Record<string, unknown>;
  const hasReviewFields = form.has("google_review_url") || form.has("google_reviews_min_interval_days");
  if (hasReviewFields) {
    raw.google_reviews_enabled = form.get("google_reviews_enabled") === "on";
    raw.google_reviews_auto_on_won = false;
  } else {
    delete raw.google_reviews_enabled;
    delete raw.google_reviews_auto_on_won;
  }

  const checked = businessProfileInput.safeParse(raw);
  if (!checked.success) {
    switch (checked.error.issues[0]?.path[0]) {
      case "pix_key":
        return "Confira o formato da chave Pix. Use CPF, CNPJ, e-mail, telefone com código do país ou chave aleatória.";
      case "location":
        return "Informe a localização em uma linha, com até 300 caracteres.";
      case "scheduling":
        return "Informe instruções de agendamento ou um link HTTP ou HTTPS válido, com até 400 caracteres.";
      case "whatsapp_number":
        return "Informe o WhatsApp com +, código do país e número.";
      case "whatsapp_message":
        return "A mensagem inicial do WhatsApp aceita até 240 caracteres.";
      case "google_review_url":
        return checked.error.issues[0]?.message ?? "Informe um link oficial de avaliação do Google válido.";
      case "google_reviews_min_interval_days":
        return "Informe um intervalo mínimo entre 1 e 365 dias.";
      default:
        return "Confira o nome do negócio e o tamanho dos campos.";
    }
  }
  const { capture_revision: _, ...values } = checked.data;
  void _;
  try {
    const active = await currentWorkspace(organization);
    if (!active || !["owner", "admin"].includes(active.role)) {
      return "Você não tem permissão para editar os dados desta empresa.";
    }
    const { client } = await organizationAccess(organization, "write");
    const table = client.from("organization_business_profiles");
    const update = await table.update(values).eq("organization_id", organization).select("organization_id").maybeSingle();
    if (update.error) throw update.error;
    if (!update.data) {
      const insert = await table.insert({ organization_id: organization, ...values });
      if (insert.error?.code === "23505") {
        return "Os dados foram alterados em outra sessão. Recarregue a página e confira antes de salvar novamente.";
      }
      if (insert.error) throw insert.error;
    }
    revalidatePath("/app/settings");
    revalidatePath("/app/settings/workspace");
    return "Dados da empresa salvos.";
  } catch {
    return "Não foi possível salvar os dados da empresa. Tente novamente mais tarde.";
  }
}
