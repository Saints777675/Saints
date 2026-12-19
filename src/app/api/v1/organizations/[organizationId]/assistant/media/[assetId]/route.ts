import { checkOrigin, readJson, respond } from "@/server/core/api";
import { patchOrgMediaAsset } from "@/server/modules/assistant/media-provider";

type Context = { params: Promise<{ organizationId: string; assetId: string }> };

export async function PATCH(request: Request, { params }: Context) {
  const { organizationId, assetId } = await params;
  return respond(async () => {
    checkOrigin(request);
    return patchOrgMediaAsset(organizationId, assetId, await readJson(request, 4_096));
  });
}
