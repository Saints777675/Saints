import { captureEvent } from "@/features/capture/contracts";
import { checkOrigin, parse, readJson, respond } from "@/server/core/api";
import { countCaptureEvent } from "@/server/modules/organizations/capture";

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  return respond(async () => {
    checkOrigin(request);
    const { slug } = await context.params;
    const event = parse(captureEvent, await readJson(request, 128));
    await countCaptureEvent(slug, event.kind, request.headers.get("origin") ?? "", request.headers.get("user-agent") ?? "");
    return null;
  });
}
