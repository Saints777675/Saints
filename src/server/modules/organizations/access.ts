import "server-only";
import { z } from "zod";
import { loadIdentity } from "@/lib/auth";
import { ApiError, parse } from "@/server/core/api";
import { workspaceTimeZone } from "@/features/crm/follow-ups";
import { canOpenWorkspaceSettings, organizationPlan, type WorkspaceChoice } from "@/features/workspace/command-catalog";

const role = z.enum(["owner","admin","member","viewer"]);
const membership = z.object({ organization_id:z.uuid(),role });
const segment = z.literal("estetica_automotiva").nullish().transform(value => value ?? undefined);
const missingColumn = (code?: string) => code === "42703" || code === "PGRST204";

export async function listOrganizations(includePlan = false) {
  const identity = await loadIdentity();
  if (!identity) throw new ApiError("unauthenticated");
  const memberships = (columns:string) => identity.client.from("organization_members")
    .select(columns).eq("user_id",identity.user.id).order("organization_id").limit(50);
  const legacy = "organization_id,role,organizations!inner(name,time_zone)";
  const planned = "organization_id,role,organizations!inner(name,time_zone,plan)";
  const modern = await memberships(includePlan
    ? "organization_id,role,organizations!inner(name,time_zone,segment,plan)"
    : "organization_id,role,organizations!inner(name,time_zone,segment)");
  const selected = missingColumn(modern.error?.code) ? await memberships(includePlan ? planned : legacy) : modern;
  const {data,error} = includePlan && missingColumn(selected.error?.code) ? await memberships(legacy) : selected;
  if (error) throw new ApiError("unavailable");
  const model = membership.extend({organizations:z.object({
    name:z.string(),time_zone:z.string().default(workspaceTimeZone),plan:z.unknown().optional(),segment,
  })});
  return model.array().parse(data).map(({organization_id,role,organizations}):WorkspaceChoice & {timeZone:string}=>({
    id:organization_id,role,name:organizations.name,timeZone:organizations.time_zone,
    ...(includePlan ? {plan:organizationPlan(organizations.plan)} : {}),
    ...(organizations.segment ? {segment:organizations.segment} : {}),
  }));
}

export async function organizationAccess(id: string, action: "read"|"write"|"delete"|"settings", includeSegment = false) {
  const identity = await loadIdentity();
  if (!identity) throw new ApiError("unauthenticated");
  const organizationId = parse(z.uuid(),id);
  const select = (columns: string) => identity.client.from("organization_members").select(columns)
    .eq("organization_id",organizationId).eq("user_id",identity.user.id).maybeSingle();
  const fields = "organization_id,role";
  const withSegment = includeSegment || action === "settings";
  const result = await select(withSegment ? fields + ",organizations!inner(segment)" : fields);
  const {data,error} = withSegment && missingColumn(result.error?.code) ? await select(fields) : result;
  if (error) throw new ApiError("unavailable");
  if (!data) throw new ApiError("not_found");
  const current = membership.extend({organizations:z.object({segment}).optional()}).parse(data);
  if (action === "settings" && !canOpenWorkspaceSettings({role:current.role,segment:current.organizations?.segment})) {
    throw new ApiError("forbidden");
  }
  if ((action === "write" || action === "delete") && (current.role === "viewer" || (action === "delete" && current.role === "member"))) {
    throw new ApiError("forbidden");
  }
  return {client:identity.client, organizationId, userId:identity.user.id, segment:current.organizations?.segment};
}
