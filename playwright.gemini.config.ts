import { defineConfig } from "@playwright/test";
import auth from "./playwright.auth.config";

const backend = "http://127.0.0.1:3184";
if (!Array.isArray(auth.webServer)) throw new Error("Servidores de autenticação indisponíveis.");

export default defineConfig({
  ...auth,
  testIgnore: [],
  testMatch: "**/gemini.spec.ts",
  outputDir: "test-results/gemini",
  webServer: [
    ...auth.webServer.map(server => server.url?.endsWith("/login") ? {
      ...server,
      env: { ...server.env, SAINTS_AI_BACKEND_URL: backend, SAINTS_AI_GATEWAY_SECRET: "local-test-gateway-" + "a".repeat(32),
        SAINTS_AI_TRANSPORT: process.env.SAINTS_AI_TRANSPORT === "json" ? "json" : "stream" },
    } : server),
    {
      command: "uv run --locked --directory backend python -m uvicorn tests.browser_app:app --host 127.0.0.1 --port 3184 --no-access-log",
      url: backend + "/health",
    },
  ],
});
