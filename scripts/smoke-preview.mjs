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
      assert.equal(new URL(response.headers.get("location"), origin).href, origin + "/login");
      assert.equal(response.headers.get("cache-control"), "private, no-store");
    }],
    ["/login", response => {
      assert.equal(response.status, 200);
      assert.match(response.headers.get("cache-control") ?? "", /no-store/);
      assert.equal(response.headers.get("referrer-policy"), "no-referrer");
    }],
    ["/robots.txt", async response => {
      assert.equal(response.status, 200);
      assert.match(await response.text(), /^Disallow: \/\r?$/m);
    }],
    ["/app", response => {
      assert.equal(response.status, 307);
      assert.equal(new URL(response.headers.get("location"), origin).href, origin + "/login");
      assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    }],
  ];

  for (const [path, verify] of routes) {
    try {
      await verify(await fetch(origin + path, { redirect: "manual", signal: AbortSignal.timeout(10_000) }));
      console.log(path + " OK");
    } catch {
      console.error(path + " falhou na verificação.");
      process.exitCode = 1;
    }
  }
}
