import assert from "node:assert/strict";
import { test } from "node:test";
import {
  authConfiguration,
  checkEnvironment,
  demoModeEnabled,
  indexingAllowed,
  internalDemoEnabled,
  isPublishableKey,
  openStudioAccessEnabled,
} from "../../src/config/environment.ts";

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

test("modo de demonstração (SAINTS_DEMO_MODE=1) falha fechado fora de ambiente local seguro", () => {
  for (const env of [
    {},
    { SAINTS_DEMO_MODE: "0" },
    { SAINTS_DEMO_MODE: "true" },
    { SAINTS_DEMO_MODE: "" },
    { SAINTS_DEMO_MODE: "1", SAINTS_AUTH_TEST: "1" },
    { SAINTS_DEMO_MODE: "1", SAINTS_REQUIRE_AUTH: "1" },
    { SAINTS_DEMO_MODE: "1", SITE_ENVIRONMENT: "preview" },
    { SAINTS_DEMO_MODE: "1", SITE_ENVIRONMENT: "staging" },
    { SAINTS_DEMO_MODE: "1", SITE_ENVIRONMENT: "production" },
    { SAINTS_DEMO_MODE: "1", SITE_ENVIRONMENT: "qa" },
    { SAINTS_DEMO_MODE: "1", SITE_URL: "https://preview.saints.example" },
    { SAINTS_DEMO_MODE: "1", SITE_URL: "origem-invalida" },
    { SAINTS_DEMO_MODE: "1", SITE_ENVIRONMENT: "local", SITE_URL: "https://preview.saints.example" },
  ]) {
    assert.equal(demoModeEnabled(env), false);
    assert.equal(openStudioAccessEnabled(env), false);
  }

  for (const env of [
    { SAINTS_DEMO_MODE: "1" },
    { SAINTS_DEMO_MODE: "1", SITE_ENVIRONMENT: "local" },
    { SAINTS_DEMO_MODE: "1", SITE_ENVIRONMENT: "local", SITE_URL: "http://127.0.0.1:3173" },
    { SAINTS_DEMO_MODE: "1", SITE_ENVIRONMENT: "local", SITE_URL: "http://localhost:3000" },
    { SAINTS_DEMO_MODE: "1", SITE_ENVIRONMENT: "local", SITE_URL: "http://[::1]:3000" },
  ]) {
    assert.equal(demoModeEnabled(env), true);
    assert.equal(openStudioAccessEnabled(env), true);
  }
});

test("checkEnvironment recusa SAINTS_DEMO_MODE=1 em perfis hospedados ou com origem não loopback", () => {
  assert.deepEqual(
    checkEnvironment("local", { SAINTS_DEMO_MODE: "1", SITE_ENVIRONMENT: "local", SITE_URL: "http://127.0.0.1:3173" }),
    [],
  );
  assert.ok(
    checkEnvironment("local", { SAINTS_DEMO_MODE: "1", ...site }).length > 0,
  );
  for (const stage of ["preview", "staging", "production"]) {
    assert.ok(
      checkEnvironment(stage, { ...site, ...supabase, SAINTS_DEMO_MODE: "1" }).length > 0,
    );
    assert.deepEqual(
      checkEnvironment(stage, { ...site, ...supabase, SAINTS_DEMO_MODE: "0" }),
      [],
    );
    assert.deepEqual(
      checkEnvironment(stage, { ...site, ...supabase }),
      [],
    );
  }
});
