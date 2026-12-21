import assert from "node:assert/strict";
import { parseSiteOrigin } from "../src/config/environment.ts";

const origin = parseSiteOrigin(process.argv[2]);
if (!origin) {
  console.error("Informe a origem HTTPS da prévia ou a origem HTTP em localhost.");
  process.exitCode = 2;
} else {
  const routes = [
    ["/healthz", response => assert.equal(response.status, 200)],
    ["/", async response => {
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("x-content-type-options"), "nosniff");
      assert.match(await response.text(), /<meta name="robots" content="noindex, nofollow"\s*\/?\s*>/i);
    }],
    ["/demo", response => {
      assert.equal(response.status, 307);
      assert.equal(new URL(response.headers.get("location"), origin).href, origin + "/");
      assert.equal(response.headers.get("cache-control"), "private, no-store");
    }],
    ["/login", response => {
      assert.equal(response.status, 307);
      assert.equal(new URL(response.headers.get("location"), origin).href, origin + "/app");
      assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    }],
    ["/robots.txt", async response => {
      assert.equal(response.status, 200);
      assert.match(await response.text(), /^Disallow: \/\r?$/m);
    }],
    ["/sitemap.xml", async response => {
      assert.equal(response.status, 200);
      const sitemap = await response.text();
      assert.match(sitemap, /<urlset\b/);
      assert.doesNotMatch(sitemap, /<loc\b/);
    }],
    ["/app", response => {
      assert.equal(response.status, 200);
      assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    }],
  ];

  for (const [path, verify] of routes) {
    try {
      const response = await fetch(origin + path, { redirect: "manual", signal: AbortSignal.timeout(10_000) });
      if (["/", "/app"].includes(path)) {
        if (origin.startsWith("https://")) {
          const hsts = response.headers.get("strict-transport-security") ?? "";
          assert.ok(Number(/(?:^|;)\s*max-age=(\d+)/i.exec(hsts)?.[1]) > 0, "HSTS ausente ou desativado");
        }
        const header = process.env.SAINTS_CSP_REPORT_ONLY === "1" ? "content-security-policy-report-only" : "content-security-policy";
        const policy = response.headers.get(header) ?? "";
        assert.match(policy, /(?:^|;)\s*script-src\s+[^;]*'nonce-[^']+'/i, "Política de scripts sem nonce");
        assert.doesNotMatch(policy, /(?:^|;)\s*script-src\s+[^;]*'unsafe-inline'/i);
      }
      await verify(response);
      console.log(path + " OK");
    } catch (error) {
      console.error(path + " falhou na verificação.", error.message);
      process.exitCode = 1;
    }
  }
}
