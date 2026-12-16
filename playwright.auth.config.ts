import { defineConfig } from "@playwright/test";

const provider = "http://127.0.0.1:3182";
const site = "http://127.0.0.1:3183";
export default defineConfig({
  testDir: "./tests/auth",
  testIgnore: ["**/gemini.spec.ts", "**/connection-monitor-ai.spec.ts", "**/ai-simulator.spec.ts", "**/support-handoff.spec.ts"],
  outputDir: "test-results/auth",
  workers: 1,
  timeout: 60_000,
  use: { baseURL: site, channel: "chromium" },
  webServer: [
    { command: "node tests/fixtures/supabase.mjs", url: provider + "/auth/v1/health" },
    { command: process.env.SAINTS_TEST_PRODUCTION === "1" ? "pnpm start --port 3183" : "pnpm dev --port 3183", url: site + "/login", timeout: 120_000, env: {
      SAINTS_AUTH_TEST: "1",
      SAINTS_CAPTURE_METRICS_SERVICE_KEY: "saints-capture-fixture-only",
      SAINTS_INTERNAL_DEMO: "0",
      SAINTS_OAUTH_PROVIDERS: "google,github",
      SAINTS_AI_BACKEND_URL: "",
      SAINTS_AI_GATEWAY_SECRET: "",
      SITE_URL: site,
      SITE_ENVIRONMENT: "local",
      SITE_INDEXING_ENABLED: "false",
      NEXT_PUBLIC_SUPABASE_URL: provider,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_saints_test",
    } },
  ],
});
