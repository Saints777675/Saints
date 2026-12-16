"use server";

import { revalidatePath } from "next/cache";
import { ApiError } from "@/server/core/api";
import { updateCapture } from "@/server/modules/organizations/capture";

export async function changeCapturePage(organization: string, expectedPage: number, expectedProfile: number, _previous: string, form: FormData) {
  const operation = form.get("operation");
  try {
    await updateCapture(organization, { operation, expectedPage, expectedProfile });
    revalidatePath("/app/settings");
    revalidatePath("/app/settings/workspace");
    if (operation === "approve") return "Dados da página aprovados.";
    if (operation === "publish") return "Página publicada.";
    return "Página retirada do ar.";
  } catch (error) {
    if (error instanceof ApiError && error.code === "conflict") return "A página ou os dados mudaram. Atualize e confira a prévia.";
    if (error instanceof ApiError && error.code === "invalid") return "Confira se os dados atuais estão aprovados e se o WhatsApp está preenchido.";
    if (error instanceof ApiError && error.code === "forbidden") return "Somente proprietários e administradores podem alterar a publicação.";
    return "Não foi possível alterar a publicação agora.";
  }
}
