import { respond } from "@/server/core/api";
import { workspaceConnectionStatus } from "@/server/modules/connection-monitor/status";

type Context = {params:Promise<{organizationId:string}>};

export async function GET(_request: Request, {params}: Context) {
  const {organizationId} = await params;
  return respond(() => workspaceConnectionStatus(organizationId));
}
