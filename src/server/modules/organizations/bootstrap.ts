import "server-only";
import type { authClient } from "@/lib/auth";

type Client = Awaited<ReturnType<typeof authClient>>;

export async function ensureAutomotiveWorkspace(client: Client, userId: string, displayName: string): Promise<boolean> {
  const existing = await client.from("personal_workspaces").select("owner_id").eq("owner_id", userId).maybeSingle();
  if (existing.error) return false;
  if (existing.data) return true;

  const { error } = await client.from("personal_workspaces").insert({
    owner_id: userId,
    name: "Meu estúdio",
    display_name: displayName.trim().slice(0, 100),
    segment: "estetica_automotiva",
  });
  return !error || error.code === "23505";
}
