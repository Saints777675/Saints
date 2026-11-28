import assert from "node:assert/strict";
import { test } from "node:test";
import { configuration, initial, suggestion } from "../../src/features/crm/templates.ts";

test("identifica segmentos em português e entrega uma configuração válida", () => {
  for (const [need, segment] of [
    ["Quero organizar uma imobiliária", "Imobiliário"],
    ["Imobiliária com cadastro de clientes, imóveis, visitas e acompanhamento de propostas", "Imobiliário"],
    ["Preciso acompanhar uma agência", "Agências"],
    ["Cadastro para minha oficina", "Oficinas"],
    ["Organizar uma equipe nova", "Genérico"],
  ]) {
    const output = configuration.parse(suggestion(need));
    assert.equal(output.segment, segment);
    assert.ok(output.fields.length);
    assert.ok(output.stages.length);
  }
});

test("restringe campos e etapas ao esquema demonstrativo", () => {
  assert.equal(configuration.safeParse({ ...initial, fields: ["Contato", "Contato"] }).success, false);
  assert.equal(configuration.safeParse({ ...initial, stages: [] }).success, false);
  assert.equal(configuration.safeParse({ ...initial, fields: ["x".repeat(41)] }).success, false);
  assert.equal(configuration.parse({ ...initial, extra: "campo fora do esquema" }).extra, undefined);
});

test("limita o objetivo gerado e mantém a entrada como dados", () => {
  const output = configuration.parse(suggestion("Organizar registros fictícios. ".repeat(20)));
  assert.ok(output.goal.length <= 140);
  assert.equal(output.name, "CRM genérico");
});
