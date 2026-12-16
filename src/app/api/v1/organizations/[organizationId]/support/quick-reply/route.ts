import { checkOrigin, readJson, respond } from "@/server/core/api";
import { prepareSupportQuickReply } from "@/server/modules/support/service";

export function POST(request: Request, { params }: {params: Promise<{organizationId: string}>}) {
  return respond(async () => {
    checkOrigin(request);
    const {organizationId} = await params;
    return prepareSupportQuickReply(organizationId, await readJson(request, 512));
  });
}
