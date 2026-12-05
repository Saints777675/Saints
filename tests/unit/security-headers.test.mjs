import assert from "node:assert/strict";
import { test } from "node:test";
import config from "../../next.config.ts";

test("o build HTTPS configura HSTS apenas para o host e o build local preserva HTTP", async t => {
  for (const [origin, expected] of [
    ["https://saints.example", "max-age=31536000"],
    ["http://localhost:3000", undefined],
  ]) {
    await t.test(origin, async () => {
      const previous = process.env.SITE_URL;
      try {
        process.env.SITE_URL = origin;
        const rules = await config.headers();
        const all = rules.find(rule => rule.source === "/:path*");
        assert.ok(all);
        assert.equal(all.headers.find(({ key }) => key === "Strict-Transport-Security")?.value, expected);
      } finally {
        if (previous === undefined) delete process.env.SITE_URL;
        else process.env.SITE_URL = previous;
      }
    });
  }
});
