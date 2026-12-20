import "server-only";
import { cache } from "react";
import { openStudioIdentity } from "@/server/open-studio/runtime";

export function authEnabled() {
  return false;
}

export function isOpenStudioMode() {
  return true;
}

export const loadIdentity = cache(async function loadIdentity() {
  return openStudioIdentity();
});

export const requireUser = cache(async function requireUser() {
  return openStudioIdentity();
});

export const loadWorkspace = cache(async function loadWorkspace() {
  const { client, user } = await requireUser();
  const { data, error } = await client
    .from("personal_workspaces")
    .select("name,display_name,segment,objective")
    .eq("owner_id", user.id)
    .maybeSingle();
  return { client, user, workspace: data, error };
});
