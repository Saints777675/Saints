type Environment = Readonly<Record<string, string | undefined>>;
export type Stage = "local" | "preview" | "staging" | "production";
export const stages: readonly Stage[] = ["local", "preview", "staging", "production"];

export function parseSiteOrigin(value?: string) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) return undefined;
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (url.protocol === "https:" || (local && url.protocol === "http:")) return url.origin;
  } catch {
    return undefined;
  }
}

export function isPublishableKey(value?: string) {
  if (!value) return false;
  if (/^sb_publishable_[\w-]+$/.test(value)) return true;
  const segments = value.split(".");
  if (segments.length !== 3 || !segments.every(segment => /^[\w-]+$/.test(segment))) return false;
  try {
    const payload = JSON.parse(atob(segments[1].replace(/-/g, "+").replace(/_/g, "/")));
    return payload.role === "anon";
  } catch {
    return false;
  }
}

export function authConfiguration(env: Environment = process.env) {
  const origin = parseSiteOrigin(env.SITE_URL);
  const provider = parseSiteOrigin(env.NEXT_PUBLIC_SUPABASE_URL);
  const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!origin || !provider || !key || !isPublishableKey(key)) return undefined;
  return { provider, key, cookieOptions: { httpOnly: true, sameSite: "lax" as const, secure: origin.startsWith("https:") } };
}

export function indexingAllowed(env: Environment = process.env) {
  return env.SITE_ENVIRONMENT === "production" && env.SITE_INDEXING_ENABLED === "true"
    && Boolean(parseSiteOrigin(env.SITE_URL)?.startsWith("https:"));
}

export function demoModeEnabled(env: Environment = process.env) {
  if (env.SAINTS_DEMO_MODE !== "1") return false;
  if (env.SAINTS_AUTH_TEST === "1" || env.SAINTS_REQUIRE_AUTH === "1") return false;
  if (env.SITE_ENVIRONMENT && env.SITE_ENVIRONMENT !== "local") return false;
  if (env.SITE_URL) {
    const origin = parseSiteOrigin(env.SITE_URL);
    if (!origin || !["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname)) return false;
  }
  return true;
}

export function openStudioAccessEnabled(env: Environment = process.env) {
  return demoModeEnabled(env);
}

export function internalDemoEnabled(env: Environment = process.env) {
  const origin = parseSiteOrigin(env.SITE_URL);
  return env.SAINTS_INTERNAL_DEMO === "1" && env.SITE_ENVIRONMENT === "local" &&
    Boolean(origin && ["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname));
}

export function checkEnvironment(stage: Stage, env: Environment = process.env) {
  const issues: string[] = [];
  const origin = parseSiteOrigin(env.SITE_URL);
  const provider = parseSiteOrigin(env.NEXT_PUBLIC_SUPABASE_URL);
  const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const mustUseAuth = stage !== "local";

  if (env.SITE_ENVIRONMENT && env.SITE_ENVIRONMENT !== stage) {
    issues.push("SITE_ENVIRONMENT deve corresponder ao perfil verificado.");
  }
  if ((stage !== "local" && !origin?.startsWith("https:")) || (env.SITE_URL && !origin)) {
    issues.push("SITE_URL deve ser uma origem válida. Ambientes hospedados exigem HTTPS.");
  }
  if ((mustUseAuth || env.NEXT_PUBLIC_SUPABASE_URL || key) && !authConfiguration(env)) {
    issues.push("Para ativar contas, defina SITE_URL, NEXT_PUBLIC_SUPABASE_URL e uma chave publicável válida.");
  } else if (mustUseAuth && !provider?.startsWith("https:")) {
    issues.push("Ambientes hospedados exigem HTTPS para NEXT_PUBLIC_SUPABASE_URL.");
  }
  if (env.SAINTS_INTERNAL_DEMO === "1" && (stage !== "local" || !internalDemoEnabled(env))) {
    issues.push("A demonstração interna exige o perfil local e uma origem de loopback.");
  }
  if (env.SAINTS_DEMO_MODE === "1" && (stage !== "local" || !demoModeEnabled({ ...env, SITE_ENVIRONMENT: stage, SAINTS_AUTH_TEST: undefined, SAINTS_REQUIRE_AUTH: undefined }))) {
    issues.push("SAINTS_DEMO_MODE=1 exige o perfil local e uma origem de loopback.");
  }
  if (key && !isPublishableKey(key)) {
    issues.push("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY aceita apenas chave publicável ou anon legada.");
  }
  if (env.SITE_INDEXING_ENABLED === "true" && (stage !== "production" || !indexingAllowed(env))) {
    issues.push("SITE_INDEXING_ENABLED=true exige o perfil production e uma origem HTTPS.");
  } else if (env.SITE_INDEXING_ENABLED && !["true", "false"].includes(env.SITE_INDEXING_ENABLED)) {
    issues.push("SITE_INDEXING_ENABLED aceita true ou false.");
  }
  return issues;
}
