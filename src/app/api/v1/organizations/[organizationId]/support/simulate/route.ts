import { checkOrigin, readJson, respond } from "@/server/core/api";
import { simulateSupportMessage } from "@/server/modules/support/service";

export async function POST(request: Request, {params}: {params: Promise<{organizationId: string}>}) {
  return respond(async () => {
    checkOrigin(request);
    const {organizationId} = await params;
    return simulateSupportMessage(organizationId, await readJson(request, 7200));
  });
}
