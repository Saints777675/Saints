import assert from "node:assert/strict";
import { test } from "node:test";
import { builderDescription, crmBuilderApply, crmBuilderPlan, includesPrivateData } from "../../src/features/assistant/crm-builder-contract.mjs";
import { commercialToolInput, commercialToolPermission } from "../../src/features/assistant/commercial-tool-contract.mjs";

const plan = {
  name: "CRM Agência", segment: "Agências", goal: "Organizar propostas de criação de sites",
  fields: ["Serviço", "Prazo"], stages: ["Novo lead", "Qualificação", "Proposta enviada"],
  tags: ["Agendar retorno"], views: ["Kanban", "Tabela"], templates: ["Proposta comercial"], automations: [],
};

test("valida a configuração editada e exige confirmação explícita para criar o CRM", () => {
  const model = Object.fromEntries(Object.entries(plan).filter(([key]) => !["tags", "templates", "automations"].includes(key)));
  assert.deepEqual(crmBuilderApply.parse({ model, confirmed: true }).model, model);
  assert.equal(crmBuilderApply.safeParse({ model }).success, false);
  assert.equal(crmBuilderApply.safeParse({ model, confirmed: false }).success, false);
  assert.equal(crmBuilderApply.safeParse({ model: plan, confirmed: true }).success, false);
  assert.equal(crmBuilderPlan.safeParse({ ...plan, manualOperation: "alterar acesso" }).success, false);
  assert.equal(crmBuilderPlan.safeParse({ ...plan, views: ["Configurar integração"] }).success, false);
  assert.equal(crmBuilderPlan.safeParse({ ...plan, stages: ["Proposta", "proposta"] }).success, false);
  assert.equal(crmBuilderPlan.safeParse({ ...plan, fields: ["Serviço".repeat(10)] }).success, false);
  assert.equal(crmBuilderPlan.safeParse({ ...plan, fields: ["Primeiro\nSegundo"] }).success, false);
});

test("limita a descrição e identifica e-mails e telefones antes do processamento externo", () => {
  assert.equal(builderDescription.parse("  Organizamos vendas de sites  "), "Organizamos vendas de sites");
  assert.equal(builderDescription.safeParse("curta").success, false);
  assert.equal(builderDescription.safeParse("x".repeat(401)).success, false);
  assert.equal(includesPrivateData("Nome da empresa, segmento e prazo"), false);
  assert.equal(includesPrivateData("contato@exemplo.com"), true);
  assert.equal(includesPrivateData("(00) 12345-0000"), true);
});

test("permite apenas ferramentas comerciais com identificadores e papéis definidos", () => {
  const leadId = "10000000-0000-4000-8000-000000000001";
  const opportunityId = "20000000-0000-4000-8000-000000000001";
  const crmId = "30000000-0000-4000-8000-000000000001";
  for (const tool of ["lead", "qualify", "propose_record"]) {
    const request = commercialToolInput.parse({ tool, leadId });
    assert.equal(commercialToolPermission(request.tool), tool === "propose_record" ? "write" : "read");
  }
  const proposal = commercialToolInput.parse({ tool: "prepare_proposal", opportunityId, crmId });
  assert.equal(commercialToolPermission(proposal.tool), "write");
  assert.equal(commercialToolInput.safeParse({ tool: "prepare_proposal", opportunityId }).success, false);
  assert.equal(commercialToolInput.safeParse({ tool: "lead", leadId: "meu lead" }).success, false);
  assert.equal(commercialToolInput.safeParse({ tool: "lead", leadId, organizationId: leadId }).success, false);
  assert.equal(commercialToolInput.safeParse({ tool: "send_message", leadId }).success, false);
});
