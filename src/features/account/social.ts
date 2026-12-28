import "server-only";

export const socialProviders = [
  { id: "google", label: "Google" },
  { id: "github", label: "GitHub" },
] as const;

export function configuredSocialProviders() {
  const enabled = new Set((process.env.SAINTS_OAUTH_PROVIDERS ?? "").split(",").map(value => value.trim()));
  return socialProviders.filter(provider => enabled.has(provider.id));
}
