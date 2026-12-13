import assert from "node:assert/strict";
import test from "node:test";
import { essentialStage, essentialStages } from "../../src/features/commercial/essential-stages.ts";

test("essentialStage agrupa etapas e desfechos do funil sem classificar perdas como novo contato", () => {
  assert.deepEqual(essentialStages, ["Novo Contato", "Em Orçamento", "Fechado / Agendado", "Retornar Depois"]);
  assert.equal(essentialStage("Novo lead", "open"), "Novo Contato");
  assert.equal(essentialStage("Proposta enviada", "open"), "Em Orçamento");
  assert.equal(essentialStage("Aprovado", "open"), "Fechado / Agendado");
  assert.equal(essentialStage("Qualquer etapa", "won"), "Fechado / Agendado");
  assert.equal(essentialStage("Perdido", "open"), "Retornar Depois");
  assert.equal(essentialStage("Perdido", "lost"), "Retornar Depois");
  assert.equal(essentialStage("Fechado", "lost"), "Retornar Depois");
});
