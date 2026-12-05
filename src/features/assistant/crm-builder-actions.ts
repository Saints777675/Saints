"use server";

import { revalidatePath } from "next/cache";
import { ApiError } from "@/server/core/api";
import { confirmCrmBuilder, prepareCrmBuilder } from "@/server/modules/assistant/crm-builder";

type Preview = Awaited<ReturnType<typeof prepareCrmBuilder>> & { id: string };
export type BuilderPreviewState = { preview?: Preview; error?: string };
export type BuilderSaveState = { modelId?: string; error?: string };

export async function previewCommercialCrm(
  organizationId: string, _state: BuilderPreviewState, form: FormData,
): Promise<BuilderPreviewState> {
  try {
    const suggestion = await prepareCrmBuilder(organizationId, form.get("description"), form.get("useProvider") === "on");
    return { preview: { ...suggestion, id: crypto.randomUUID() } };
  } catch (error) {
    if (error instanceof ApiError && error.code === "invalid") {
      return { error: "Descreva o negócio em 10 a 400 caracteres. Retire e-mails, telefones, documentos e credenciais." };
    }
    return { error: error instanceof ApiError ? error.message : "A prévia está indisponível. Tente novamente." };
  }
}

const lines = (value: FormDataEntryValue | null) => typeof value === "string"
  ? value.split(/\r?\n/u).map(line => line.trim()).filter(Boolean) : [];

export async function saveCommercialCrm(
  organizationId: string, _state: BuilderSaveState, form: FormData,
): Promise<BuilderSaveState> {
  if (form.get("confirmed") !== "on") return { error: "Confirme a revisão para criar o CRM." };
  try {
    const model = await confirmCrmBuilder(organizationId, {
      confirmed: true,
      model: {
        name: form.get("name"), segment: form.get("segment"), goal: form.get("goal"),
        fields: lines(form.get("fields")), stages: lines(form.get("stages")), views: form.getAll("views"),
      },
    });
    revalidatePath("/app/crm/saved");
    return { modelId: model.id };
  } catch (error) {
    if (error instanceof ApiError && error.code === "invalid") {
      return { error: "Confira os rótulos, escolha uma visualização e use nomes diferentes dentro de cada lista." };
    }
    return { error: error instanceof ApiError ? error.message : "O modelo ficou indisponível. Tente novamente." };
  }
}
