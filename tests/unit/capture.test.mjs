import { test } from "node:test";
import assert from "node:assert/strict";
import { captureCommand, captureContent, captureEvent, captureSlug, normalizeWhatsApp, whatsappHref } from "../../src/features/capture/contracts.ts";

test("WhatsApp exige código internacional e codifica a mensagem no endereço oficial", () => {
  assert.equal(normalizeWhatsApp("+55 (11) 99999-0000"), "+5511999990000");
  assert.equal(normalizeWhatsApp("11999990000"), undefined);
  assert.equal(normalizeWhatsApp("+55 11 99999-0000 ext 9"), undefined);
  assert.equal(normalizeWhatsApp(""), "");
  assert.equal(whatsappHref("+5511999990000", "Olá, A & B?"), "https://wa.me/5511999990000?text=Ol%C3%A1%2C%20A%20%26%20B%3F");
  assert.equal(whatsappHref("https://example.test", ""), undefined);
});

test("endereço público e eventos têm formatos fechados", () => {
  assert.equal(captureSlug.safeParse("p-" + "a".repeat(24)).success, true);
  for (const slug of ["app", "demo", "login", "api", "p-../api", "p-" + "z".repeat(24)]) {
    assert.equal(captureSlug.safeParse(slug).success, false);
  }
  assert.equal(captureEvent.safeParse({ kind: "visit", ip: "example" }).success, false);
  assert.equal(captureEvent.safeParse({ kind: "message" }).success, false);
  assert.equal(captureCommand.safeParse({ operation: "approve", expectedPage: -1, expectedProfile: 1 }).success, false);
});

test("a leitura aceita texto armazenado no limite de caracteres do PostgreSQL", () => {
  const profile = {
    business_name: "  " + "🛠".repeat(100) + " ",
    services: "🛠".repeat(2000),
    hours: "",
    location: "🛠".repeat(300),
    whatsapp_number: "+5511999990000",
    whatsapp_message: "🛠".repeat(240),
  };
  assert.equal(captureContent.parse(profile).business_name, profile.business_name.trim());
  assert.equal(captureContent.parse(profile).location, profile.location);
  assert.equal(captureContent.safeParse({ ...profile, location: profile.location + "a" }).success, false);
});
