import "server-only";

import { z } from "zod";
import { commercialToolInput, commercialToolPermission } from "@/features/assistant/commercial-tool-contract.mjs";
import { workspacePath } from "@/features/workspace/command-catalog";
import { ApiError, parse } from "@/server/core/api";
import { minuteLimit } from "@/server/core/rate-limit";
import { organizationAccess } from "@/server/modules/organizations/access";

const leadProjection = z.object({
  name: z.string(), company: z.string().nullable(), segment: z.string().nullable(),
  location: z.string().nullable(), source: z.string().nullable(), next_contact: z.iso.date().nullable(),
});
const contactProjection = z.object({ name: z.string(), customer_at: z.string().nullable() });
const dealProjection = z.object({ title: z.string(), stage: z.string(), outcome: z.enum(["open", "won", "lost"]), next_contact: z.iso.date().nullable() });
const limit = minuteLimit(20);

export type CommercialToolResult = { title: string; lines: string[]; href?: string };

function read<T>(result: { data: unknown; error: unknown }, schema: z.ZodType<T>): T {
  if (result.error) throw new ApiError("unavailable");
  if (!result.data) throw new ApiError("not_found");
  return schema.parse(result.data);
}

const dateLabel = (date: string) => date.split("-").reverse().join("/");

export async function runCommercialTool(organizationId: string, input: unknown): Promise<CommercialToolResult> {
  const selected = parse(commercialToolInput, input);
  const { client, organizationId: org, userId } = await organizationAccess(organizationId, commercialToolPermission(selected.tool));
  limit(userId);

  if (selected.tool === "customer") {
    const record = read(await client.from("commercial_contacts").select("name,customer_at")
      .eq("organization_id", org).eq("id", selected.contactId).maybeSingle(), contactProjection);
    return { title: "Resumo do cadastro", lines: [record.name, record.customer_at ? "Cliente no workspace" : "Contato no workspace"] };
  }

  if ("leadId" in selected) {
    const record = read(await client.from("commercial_leads").select("name,company,segment,location,source,next_contact")
      .eq("organization_id", org).eq("id", selected.leadId).maybeSingle(), leadProjection);
    if (selected.tool === "qualify") {
      return { title: "O que verificar para qualificar", lines: [
        record.segment ? `Compare o segmento informado (${record.segment}) com o perfil que sua empresa atende.` : "Confirme o segmento da empresa.",
        record.source ? `Considere a origem do lead (${record.source}) ao escolher a abordagem.` : "Registre de onde veio o lead.",
        "Confirme a necessidade do cliente, o interesse e o prazo antes de definir uma classificação.",
      ] };
    }
    if (selected.tool === "propose_record") {
      return { title: "Rascunho de negociação", lines: [
        `Nome sugerido · Atendimento a ${record.company || record.name}`,
        record.next_contact ? `Próximo retorno sugerido · ${dateLabel(record.next_contact)}` : "Defina um próximo contato com a pessoa.",
        "Use a ação de converter no lead para revisar e gravar a negociação.",
      ] };
    }
    return { title: "Resumo do lead", lines: [record.name, record.company, record.segment, record.location, record.source].filter((value): value is string => Boolean(value)) };
  }

  const record = read(await client.from("crm_opportunities").select("title,stage,outcome,next_contact")
    .eq("organization_id", org).eq("crm_id", selected.crmId).eq("id", selected.opportunityId).maybeSingle(), dealProjection);
  const state = { open: "Em aberto", won: "Ganha", lost: "Perdida" }[record.outcome];
  if (selected.tool === "prepare_proposal") {
    const offer = [org, selected.crmId, selected.opportunityId].join(":");
    return { title: "Preparar proposta", lines: [record.title, "Abra o editor para revisar escopo, itens, valores e condições."],
      href: workspacePath(`/app/assistant?${new URLSearchParams({ offer })}#oferta`, org) };
  }
  if (selected.tool === "follow_up") {
    return { title: "Sugestão de retorno", lines: record.outcome === "open" ? [
      record.next_contact ? `Retorno agendado para ${dateLabel(record.next_contact)}.` : "Combine uma data para o próximo contato.",
      "Rascunho · Olá! Você conseguiu avaliar o que conversamos? Posso esclarecer dúvidas ou alinhar o próximo passo.",
    ] : [`A negociação está encerrada (${state.toLowerCase()}). Consulte o histórico antes de retomar o contato.`] };
  }
  return { title: "Resumo da negociação", lines: [record.title, `Etapa · ${record.stage}`, state,
    record.next_contact ? `Próximo retorno · ${dateLabel(record.next_contact)}` : "Retorno ainda sem data.",
  ] };
}
