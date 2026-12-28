import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { redirect } from "next/navigation";
import { cache } from "react";
import { authConfiguration } from "@/config/environment";
import { isDemoMode as isSiteDemoMode } from "@/config/site";
import { openStudioIdentity } from "@/server/open-studio/runtime";
import { supabaseFetch } from "@/lib/supabase-fetch";
import { sessionCookieOptions, sessionOnlyCookie } from "@/lib/session-cookies";

export function authEnabled() {
  return Boolean(authConfiguration());
}

export function isOpenStudioMode() {
  return isSiteDemoMode();
}

export function isDemoMode() {
  return isSiteDemoMode();
}

export async function setSessionPersistence(remember: boolean) {
  const jar = await cookies();
  if (remember) {
    if (jar.has(sessionOnlyCookie)) jar.delete(sessionOnlyCookie);
    return;
  }
  const config = authConfiguration();
  if (config) jar.set(sessionOnlyCookie, "1", { ...config.cookieOptions, path: "/" });
}

export async function authClient() {
  const config = authConfiguration();
  if (!config) throw new Error("A configuração de autenticação está indisponível.");
  const jar = await cookies();
  const sessionOnly = jar.get(sessionOnlyCookie)?.value === "1";
  return createServerClient(config.provider, config.key, {
    global: { fetch: supabaseFetch },
    cookieOptions: config.cookieOptions,
    cookies: {
      getAll: () => jar.getAll(),
      setAll(values) {
        try {
          for (const { name, value, options } of values) {
            jar.set(name, value, sessionCookieOptions(options, sessionOnly));
          }
        } catch {
          /* Server Components read the session refreshed by proxy. */
        }
      },
    },
  });
}

export const loadIdentity = cache(async function loadIdentity() {
  if (authEnabled()) {
    const client = await authClient();
    const { data: { user }, error } = await client.auth.getUser();
    if (!error && user) return { client, user };
  }
  if (isOpenStudioMode()) return openStudioIdentity();
  return null;
});

export const requireUser = cache(async function requireUser() {
  const identity = await loadIdentity();
  if (!identity) redirect("/login");
  return identity;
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
