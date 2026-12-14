import assert from "node:assert/strict";
import test from "node:test";
import { classifySupportMessage } from "../../src/server/modules/support/classification.ts";

test("pedido de chave Pix e confirmação de agendamento indicam intenção de compra", () => {
  for (const message of [
    "Me manda a chave Pix para pagar.", "Confirmo o agendamento para terça.",
    "Fechado, pode agendar para terça às 14h.", "Pode reservar para mim.",
  ]) {
    assert.deepEqual(classifySupportMessage(message), { reason: "purchase_intent", hot: true }, message);
  }
});

test("pedido de atendente tem precedência e mantém a marca de lead quente", () => {
  for (const message of [
    "Quero falar com um atendente.", "Preciso de ajuda humana.", "Prefiro atendimento humano.",
    "Não quero pagar agora, mas quero falar com um atendente.",
  ]) {
    assert.deepEqual(classifySupportMessage(message), { reason: "human_requested", hot: false }, message);
  }
  assert.deepEqual(classifySupportMessage("Pode me enviar a chave Pix? Quero falar com um atendente."), {
    reason: "human_requested", hot: true,
  });
});

test("perguntas sobre disponibilidade e intenções negadas seguem para classificação de escopo", () => {
  for (const message of [
    "Vocês aceitam Pix?", "Tem horário amanhã?", "Não quero confirmar a reserva.",
    "Não preciso de um atendente.", "Não prefiro atendimento humano.", "Não me mande a chave Pix.",
    "Como posso agendar?", "Pode agendar pelo site?", "A equipe pode agendar se tiver vaga?",
    "Não pode agendar para terça.",
    "Como funciona a fotossíntese?",
  ]) {
    assert.deepEqual(classifySupportMessage(message), { reason: null, hot: false }, message);
  }
});
