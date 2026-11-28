import assert from "node:assert/strict";
import { test } from "node:test";
import { authConfiguration, checkEnvironment, indexingAllowed, internalDemoEnabled, isPublishableKey } from "../../src/config/environment.ts";

const site = { SITE_URL: "https://preview.saints.example" };
const supabase = { NEXT_PUBLIC_SUPABASE_URL: "https://saints.supabase.example", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fixture" };
const legacy = role => "eyJhbGciOiJIUzI1NiJ9." + Buffer.from(JSON.stringify({ role })).toString("base64url") + ".test";

test("ambientes hospedados exigem provedor e origem HTTPS", () => {
  assert.deepEqual(checkEnvironment("local", {}), []);
  assert.equal(checkEnvironment("preview", site).length, 1);
  assert.deepEqual(checkEnvironment("preview", {...site, ...supabase}), []);
  assert.equal(checkEnvironment("staging", site).length, 1);
  assert.ok(checkEnvironment("preview", { SITE_URL: "http://preview.saints.example" }).length);
  assert.ok(checkEnvironment("staging", { ...site, ...supabase, NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:3182" }).length);
  assert.deepEqual(checkEnvironment("staging", { ...site, ...supabase }), []);
});

test("a demonstração interna exige configuração local explícita", () => {
  const local = { SITE_URL:"http://127.0.0.1:3173", SITE_ENVIRONMENT:"local" };
  assert.equal(internalDemoEnabled(local), false);
  assert.equal(internalDemoEnabled({...local, SAINTS_INTERNAL_DEMO:"1"}), true);
  assert.equal(internalDemoEnabled({...local, ...site, SAINTS_INTERNAL_DEMO:"1"}), false);
  assert.equal(internalDemoEnabled({...local, SITE_ENVIRONMENT:"preview", SAINTS_INTERNAL_DEMO:"1"}), false);
});

test("indexação é opt-in sem afetar prévias HTTPS", () => {
  assert.equal(indexingAllowed(site), false);
  assert.equal(indexingAllowed({ SITE_URL: "http://127.0.0.1:3000", SITE_INDEXING_ENABLED: "true" }), false);
  assert.equal(indexingAllowed({ ...site, SITE_ENVIRONMENT: "production", SITE_INDEXING_ENABLED: "true" }), true);
  assert.ok(checkEnvironment("staging", { ...site, ...supabase, SITE_INDEXING_ENABLED: "true" }).length);
});

test("sessão exige origem válida e recusa chaves privilegiadas", () => {
  for (const key of ["sb_secret_test", legacy("service_role"), "chave-inválida"]) {
    const env = { ...site, ...supabase, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key };
    assert.equal(authConfiguration(env), undefined);
    assert.equal(checkEnvironment("local", env).join(" ").includes(key), false);
  }
  assert.equal(isPublishableKey(legacy("anon")), true);
  assert.equal(authConfiguration({ ...site, ...supabase, SITE_URL: "https://user:pass@example.com" }), undefined);
  assert.deepEqual(authConfiguration({ ...site, ...supabase })?.cookieOptions, { httpOnly: true, sameSite:"lax", secure: true });
  assert.deepEqual(authConfiguration({ ...supabase, SITE_URL: "http://127.0.0.1:3000" })?.cookieOptions, { httpOnly: true, sameSite:"lax", secure: false });
});
