import { respond } from "@/server/core/api";
import { readStudioMaintenanceReturns } from "@/server/modules/operations/studio-today";

type Context = { params: Promise<{ organizationId: string }> };

export async function GET(request: Request, { params }: Context) {
  const { organizationId } = await params;
  const status = new URL(request.url).searchParams.get("status") ?? undefined;
  return respond(() => readStudioMaintenanceReturns(organizationId, status ? { status } : {}));
}
