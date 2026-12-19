import { revalidatePath } from "next/cache";
import { checkOrigin, readJson, respond } from "@/server/core/api";
import { decideAssistantProposal } from "@/server/modules/assistant/operations";

type Context = { params: Promise<{ organizationId: string; proposalId: string }> };

export async function POST(request: Request, { params }: Context) {
  const { organizationId, proposalId } = await params;
  return respond(async () => {
    checkOrigin(request);
    const result = await decideAssistantProposal(
      organizationId,
      proposalId,
      await readJson(request, 4_096),
    );
    if (result.executed) {
      revalidatePath("/app");
      revalidatePath("/app/agenda");
      revalidatePath("/app/assistant");
      revalidatePath("/app/sales/contacts");
      revalidatePath("/app/sales/opportunities");
      revalidatePath("/app/sales/proposals");
      revalidatePath("/app/settings/workspace");
    }
    return result;
  });
}
