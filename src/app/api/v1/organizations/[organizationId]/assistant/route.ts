import { checkOrigin, readJson, respond } from "@/server/core/api";
import { readAssistantBootstrap, runAssistantTurn } from "@/server/modules/assistant/operations";

type Context = { params: Promise<{ organizationId: string }> };

export async function GET(_request: Request, { params }: Context) {
  const { organizationId } = await params;
  return respond(() => readAssistantBootstrap(organizationId));
}

export async function POST(request: Request, { params }: Context) {
  const { organizationId } = await params;
  return respond(async () => {
    checkOrigin(request);
    return runAssistantTurn(organizationId, await readJson(request, 24_576));
  });
}
