import { checkOrigin, readJson, respond } from "@/server/core/api";
import { generateOrgMedia, readOrgMediaLibrary } from "@/server/modules/assistant/media-provider";

type Context = { params: Promise<{ organizationId: string }> };

export async function GET(request: Request, { params }: Context) {
  const { organizationId } = await params;
  const query = new URL(request.url).searchParams;
  const savedOnly = query.get("saved") === "1" || query.get("saved") === "true";
  return respond(() => readOrgMediaLibrary(organizationId, { savedOnly }));
}

export async function POST(request: Request, { params }: Context) {
  const { organizationId } = await params;
  return respond(async () => {
    checkOrigin(request);
    return generateOrgMedia(organizationId, await readJson(request, 8_192));
  }, 201);
}
