"use server";

import { ApiError } from "@/server/core/api";
import { runCommercialTool, type CommercialToolResult } from "@/server/modules/assistant/commercial-tools";

export type CommercialToolTarget = { organizationId: string; leadId?: string; contactId?: string; crmId?: string; opportunityId?: string };
export type CommercialToolState = { result?: CommercialToolResult; error?: string };

export async function requestCommercialTool(
  target: CommercialToolTarget, _state: CommercialToolState, form: FormData,
): Promise<CommercialToolState> {
  const tool = form.get("tool");
  const input = tool === "customer" ? { tool, contactId: target.contactId }
    : tool === "lead" || tool === "qualify" || tool === "propose_record" ? { tool, leadId: target.leadId }
      : { tool, crmId: target.crmId, opportunityId: target.opportunityId };
  try {
    return { result: await runCommercialTool(target.organizationId, input) };
  } catch (error) {
    return { error: error instanceof ApiError ? error.message : "A consulta está indisponível. Tente novamente." };
  }
}
