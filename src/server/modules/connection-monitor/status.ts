import "server-only";
import { z } from "zod";
import { connectionStatusMaxAgeMs, type ConnectionStatus } from "@/features/workspace/connection-status";
import { ApiError } from "@/server/core/api";
import { organizationAccess } from "@/server/modules/organizations/access";

const channelState = z.object({
  status: z.enum(["connected", "disconnected", "unknown"]),
  checked_at: z.iso.datetime({offset:true}),
  simulated: z.boolean(),
});

export async function workspaceConnectionStatus(id: string): Promise<ConnectionStatus> {
  const {client, organizationId} = await organizationAccess(id, "read");
  const {data, error} = await client.from("connection_channel_states").select("status,checked_at,simulated")
    .eq("organization_id", organizationId).retry(false).maybeSingle();
  if (error && error.code !== "42P01" && error.code !== "PGRST205") throw new ApiError("unavailable");
  if (data === null) return {status:"unknown", checkedAt:null, simulated:false};
  const state = channelState.safeParse(data);
  if (!state.success) throw new ApiError("unavailable");

  const checkedAt = new Date(state.data.checked_at);
  const age = Math.abs(Date.now() - checkedAt.getTime());
  return {
    status: age >= connectionStatusMaxAgeMs ? "unknown" : state.data.status,
    checkedAt: checkedAt.toISOString(),
    simulated: state.data.simulated,
  };
}
