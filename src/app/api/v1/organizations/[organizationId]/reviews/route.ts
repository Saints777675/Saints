import { checkOrigin, readJson, respond } from "@/server/core/api";
import { executeReviewCommand, listOrganizationReviews } from "@/server/modules/reviews/service";

type Context = { params: Promise<{ organizationId: string }> };

export async function GET(request: Request, { params }: Context) {
  const { organizationId } = await params;
  const opportunityId = new URL(request.url).searchParams.get("opportunityId") ?? undefined;
  return respond(() => listOrganizationReviews(organizationId, opportunityId));
}

export async function POST(request: Request, { params }: Context) {
  return respond(async () => {
    checkOrigin(request);
    const { organizationId } = await params;
    return executeReviewCommand(organizationId, await readJson(request, 12_288));
  });
}
