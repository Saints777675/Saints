import { z } from "../../lib/validation.mjs";

export const commercialToolInput = z.discriminatedUnion("tool", [
  z.strictObject({ tool: z.literal("customer"), contactId: z.uuid() }),
  z.strictObject({ tool: z.enum(["lead", "qualify", "propose_record"]), leadId: z.uuid() }),
  z.strictObject({ tool: z.enum(["summarize", "follow_up", "prepare_proposal"]), crmId: z.uuid(), opportunityId: z.uuid() }),
]);

export const commercialToolPermission = tool => tool === "prepare_proposal" || tool === "propose_record" ? "write" : "read";
