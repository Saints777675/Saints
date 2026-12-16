import { checkOrigin, readJson, respond } from "@/server/core/api";
import { manageProspectPreview } from "@/server/modules/crm/prospect-previews";

export async function POST(request: Request, context: { params: Promise<{ organizationId: string }> }) {
  const { organizationId } = await context.params;
  return respond(async () => {
    checkOrigin(request);
    return manageProspectPreview(organizationId, await readJson(request, 8192));
  });
}
