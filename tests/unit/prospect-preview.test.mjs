import assert from "node:assert/strict";
import { test } from "node:test";
import { prospectCommand, validateProspectLink } from "../../src/features/commercial/prospect-preview.ts";

test("links de negócio são normalizados sem parâmetros de rastreamento", () => {
  assert.deepEqual(validateProspectLink(" https://instagram.com/Oficina.Exemplo/?igsh=teste "), {
    source: "instagram", url: "https://www.instagram.com/oficina.exemplo/",
  });
  assert.deepEqual(validateProspectLink("https://www.google.com.br/maps/place/Oficina+Teste/@0,0,10z/data=!4m2!3m1!1splace?entry=ttu"), {
    source: "maps", url: "https://www.google.com/maps/place/Oficina+Teste/data=!4m2!3m1!1splace",
  });
  for (const link of [
    "https://maps.app.goo.gl/Exemplo123?s=1", "https://goo.gl/maps/Exemplo123",
    "https://www.google.com/maps/search/?api=1&query=Oficina+Teste&query_place_id=ChIJexemplo",
    "https://maps.google.com/?cid=12345678", "https://maps.google.com/?q=Oficina+Teste",
  ]) assert.equal(validateProspectLink(link)?.source, "maps", link);
});

test("URLs de outras origens, endereços internos e rotas genéricas são recusados", () => {
  for (const link of [
    "https://instagram.com.evil.example/oficina", "https://instagram.com@evil.example/oficina",
    "https://evil.example@instagram.com/oficina", "https://instagram.com:444/oficina",
    "https://instagram.com\\@evil.example/oficina", "http://instagram.com/oficina",
    "file:///etc/hosts", "https://127.0.0.1/empresa", "https://instagram.com/reels",
    "https://instagram.com/p/123", "https://www.google.com/url?q=https%3A%2F%2Fexample.test",
    "https://www.google.com/maps/place/A%2FB", "https://maps.app.goo.gl/",
  ]) assert.equal(validateProspectLink(link), null, link);
});

test("revisão só recebe campos previstos e exige ao menos um valor", () => {
  const id = "20000000-0000-4000-8000-000000000001";
  const values = { business_name: " Oficina ", services: "", address: "", hours: "" };
  const command = { action: "review", id, lead: id, values };
  assert.equal(prospectCommand.parse(command).values.business_name, "Oficina");
  assert.equal(prospectCommand.safeParse({ ...command, reviewed_by: id }).success, false);
  assert.equal(prospectCommand.safeParse({ ...command, values: { ...values, business_name: "  " } }).success, false);
  assert.equal(prospectCommand.safeParse({ ...command, values: { ...values, services: "a".repeat(1001) } }).success, false);
});
