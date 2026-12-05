import { checkOrigin, readJson, respond } from "@/server/core/api";
import { changeSupport, supportInbox } from "@/server/modules/support/service";

type Context = {params: Promise<{organizationId: string}>};

export async function GET(request: Request, {params}: Context) {
  const {organizationId} = await params;
  const query = new URL(request.url).searchParams;
  return respond(() => supportInbox(organizationId, {
    page: query.get("page") ?? undefined, conversationId: query.get("conversationId") ?? undefined,
  }));
}

export async function POST(request: Request, {params}: Context) {
  return respond(async () => {
    checkOrigin(request);
    const {organizationId} = await params;
    return changeSupport(organizationId, await readJson(request, 13000));
  });
}
