import "server-only";

import { builderDescription, crmBuilderApply, crmBuilderPlan, includesPrivateData } from "@/features/assistant/crm-builder-contract.mjs";
import { initial, suggestion } from "@/features/crm/templates";
import { ApiError, parse } from "@/server/core/api";
import { minuteLimit } from "@/server/core/rate-limit";
import { createCrm } from "@/server/modules/crm/service";
import { organizationAccess } from "@/server/modules/organizations/access";
import { requestCrmBuilder } from "./gemini-gateway";

const limit = minuteLimit(12);
const stages = ["Novo lead", "Qualificação", "Primeiro contato", "Negociação", "Proposta enviada", "Fechado", "Perdido"];

function localCrmPlan(description: string) {
  const model = suggestion(description);
  return parse(crmBuilderPlan, {
    name: model.name,
    segment: model.segment,
    goal: "Acompanhar oportunidades do primeiro contato ao fechamento",
    fields: model.fields,
    stages,
    tags: ["Prioridade alta", "Retorno pendente"],
    views: ["Kanban", "Tabela", "Lista"],
    templates: ["Proposta comercial", "Orçamento", "Retorno de proposta"],
    automations: ["Lembrar o responsável na data do retorno", "Revisar a proposta quando a negociação mudar de etapa"],
  });
}

export async function prepareCrmBuilder(organizationId: string, input: unknown, useProvider: boolean) {
  const access = await organizationAccess(organizationId, "write");
  limit(access.userId);
  const description = parse(builderDescription, input);
  if (includesPrivateData(description)) throw new ApiError("invalid");
  if (useProvider) {
    const remote = crmBuilderPlan.safeParse(await requestCrmBuilder(access, description).catch(() => undefined));
    if (remote.success && !includesPrivateData(JSON.stringify(remote.data))) {
      return { plan: remote.data, source: "provider" as const };
    }
  }
  return { plan: localCrmPlan(description), source: useProvider ? "fallback" as const : "template" as const };
}

export async function confirmCrmBuilder(organizationId: string, input: unknown) {
  const { model } = parse(crmBuilderApply, input);
  const { id } = await createCrm(organizationId, { ...initial, ...model });
  return { id };
}
