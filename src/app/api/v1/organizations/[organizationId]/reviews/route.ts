import { checkOrigin, readJson, respond } from "@/server/core/api";
import { executeReviewCommand, listOrganizationReviews } from "@/server/modules/reviews/service";

type Context = { params: Promise<{ organizationId: string }> };

export async function GET(request: Request, { params }: Context) {
  const { organizationId } = await params;
  const { searchParams } = new URL(request.url);
  return respond(() => listOrganizationReviews(
    organizationId, searchParams.get("opportunityId"), searchParams.get("contactId"),
  ));
}

export async function POST(request: Request, { params }: Context) {
  return respond(async () => {
    checkOrigin(request);
    const { organizationId } = await params;
    return executeReviewCommand(organizationId, await readJson(request, 12_288));
  });
}
