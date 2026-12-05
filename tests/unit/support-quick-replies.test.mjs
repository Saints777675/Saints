import assert from "node:assert/strict";
import { test } from "node:test";
import { businessProfileInput, emptyBusinessProfile } from "../../src/features/workspace/business-profile.ts";
import { quickReplyText } from "../../src/server/modules/support/quick-reply-text.ts";

const profile = {...emptyBusinessProfile,business_name:"Oficina Exemplo"};

test("valida os formatos de Pix sem alterar os dados comerciais antigos", () => {
  for (const [pix_key, expected] of [
    [" 529.982.247-25 ", "52998224725"],
    ["12.345.678/0001-00", "12345678000100"],
    ["ab.123.4cd/0001-99", "AB1234CD000199"],
    ["+55 (11) 90000-1234", "+5511900001234"],
    ["pix@oficina.example", "pix@oficina.example"],
    ["PIX@OFICINA.EXAMPLE", "pix@oficina.example"],
    ["550e8400-e29b-41d4-a716-446655440000", "550e8400-e29b-41d4-a716-446655440000"],
  ]) {
    const saved = businessProfileInput.parse({...profile, pix_key, services:"Revisão", payment:"Cartão"});
    assert.equal(saved.pix_key, expected);
    assert.equal(saved.services, "Revisão");
    assert.equal(saved.payment, "Cartão");
  }
  assert.equal(businessProfileInput.safeParse({...profile, pix_key:"chave inválida"}).success, false);
});

test("valida endereço, instruções e links de agendamento", () => {
  for (const scheduling of ["Agende com dois dias de antecedência.", "Agende em https://agenda.example/horarios"]) {
    assert.equal(businessProfileInput.safeParse({...profile, location:"Rua Exemplo, 12", scheduling}).success, true);
  }
  for (const scheduling of ["javascript:alert(1)", "https://", "https:agenda.example", "https://usuario:senha@agenda.example", "x".repeat(401)]) {
    assert.equal(businessProfileInput.safeParse({...profile, scheduling}).success, false, scheduling);
  }
  assert.equal(businessProfileInput.safeParse({...profile, location:"Rua\nCasa"}).success, false);
  assert.equal(businessProfileInput.safeParse({...profile, location:"x".repeat(301)}).success, false);
});

test("atalhos conservam o texto salvo e ignoram campos vazios", () => {
  assert.equal(quickReplyText(profile,"pix"), null);
  assert.equal(quickReplyText(null,"location"), null);
  assert.equal(quickReplyText({...profile,pix_key:"pix@oficina.example"},"pix"), "Chave Pix: pix@oficina.example");
  assert.equal(quickReplyText({...profile,location:"Rua Exemplo, 12"},"location"), "Localização: Rua Exemplo, 12");
  assert.equal(quickReplyText({...profile,scheduling:"https://oficina.example/agenda"},"scheduling"), "Agendamento: https://oficina.example/agenda");
  assert.equal(quickReplyText({...profile,services:"x".repeat(2000)},"services"), "x".repeat(2000));
});
