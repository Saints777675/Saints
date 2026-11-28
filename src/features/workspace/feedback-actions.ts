"use server";
import { z } from "zod";
import { loadWorkspace } from "@/lib/auth";
import { feedbackCategories } from "./catalog";

const feedback = z.object({
  category: z.enum(feedbackCategories),
  rating: z.enum(["", "1", "2", "3", "4", "5"]),
  message: z.string().trim().min(10).max(1000),
});

export async function submitFeedback(_previous: string, form: FormData) {
  const details = feedback.safeParse(Object.fromEntries(form));
  if (!details.success) return "Confira a categoria, a nota e o comentário.";
  const { client, workspace } = await loadWorkspace();
  if (!workspace) return "Abra seu workspace antes de enviar feedback.";

  const { category, rating, message } = details.data;
  const { error } = await client.from("workspace_feedback").insert({
    category, rating: rating ? Number(rating) : null, message,
  });
  return error
    ? "Não foi possível registrar seu feedback. Tente novamente mais tarde."
    : "Feedback registrado no seu workspace.";
}
