import { checkOrigin, readJson, respond } from "@/server/core/api";
import { submitPublicPrivateFeedback } from "@/server/modules/reviews/service";

type Context = { params: Promise<{ token: string }> };

export async function POST(request: Request, { params }: Context) {
  return respond(async () => {
    checkOrigin(request);
    const { token } = await params;
    return submitPublicPrivateFeedback(token, await readJson(request, 4096));
  });
}
