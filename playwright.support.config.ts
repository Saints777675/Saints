import { defineConfig } from "@playwright/test";

const sitePort = 3283;
const provider = "http://127.0.0.1:3282";
const site = `http://127.0.0.1:${sitePort}`;
const backend = "http://127.0.0.1:3284";
const serviceKey = "fixture-support-service";
const fixturePorts = { SAINTS_FIXTURE_SUPABASE_PORT: "3282", SAINTS_FIXTURE_SITE_PORT: String(sitePort) };

export default defineConfig({
  testDir: "./tests/auth",
  testMatch: "**/support-handoff.spec.ts",
  outputDir: "test-results/support",
  workers: 1,
  timeout: 60_000,
  use: { baseURL: site, channel: "chromium" },
  webServer: [
    { command: "node tests/fixtures/supabase.mjs", url: provider + "/auth/v1/health", env: {
      ...fixturePorts, SAINTS_SUPPORT_FIXTURE_SERVICE_KEY: serviceKey,
    } },
    { command: `pnpm dev --port ${sitePort}`, url: site + "/login", timeout: 120_000, env: {
      SAINTS_AUTH_TEST: "1",
      SAINTS_INTERNAL_DEMO: "0",
      SAINTS_SUPPORT_SIMULATION: "1",
      SAINTS_SUPPORT_LOCAL_SERVICE_KEY: serviceKey,
      SAINTS_AI_BACKEND_URL: backend,
      SAINTS_AI_GATEWAY_SECRET: "local-test-gateway-" + "a".repeat(32),
      SITE_URL: site,
      SITE_ENVIRONMENT: "local",
      SITE_INDEXING_ENABLED: "false",
      NEXT_PUBLIC_SUPABASE_URL: provider,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_saints_test",
    } },
    {
      command: "uv run --locked --directory backend python -m uvicorn tests.browser_app:app --host 127.0.0.1 --port 3284 --no-access-log",
      url: backend + "/health",
      env: { ...fixturePorts, SAINTS_SUPPORT_SIMULATION: "1" },
    },
  ],
});
