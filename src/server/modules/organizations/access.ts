import "server-only";
import { z } from "zod";
import { loadIdentity } from "@/lib/auth";
import { ApiError, parse } from "@/server/core/api";
import { workspaceTimeZone } from "@/features/crm/follow-ups";
import { organizationPlan, type OrganizationPlan } from "@/features/workspace/command-catalog";

const role = z.enum(["owner","admin","member","viewer"]);
const membership = z.object({ organization_id:z.uuid(),role });

export async function listOrganizations(includePlan = false) {
  const identity = await loadIdentity();
  if (!identity) throw new ApiError("unauthenticated");
  const memberships = (columns:string) => identity.client.from("organization_members")
    .select(columns).eq("user_id",identity.user.id).order("organization_id").limit(50);
  const legacy = "organization_id,role,organizations!inner(name,time_zone)";
  const selected = includePlan ? await memberships("organization_id,role,organizations!inner(name,time_zone,plan)") : await memberships(legacy);
  const {data,error} = includePlan && (selected.error?.code === "42703" || selected.error?.code === "PGRST204")
    ? await memberships(legacy) : selected;
  if (error) throw new ApiError("unavailable");
  const model = membership.extend({organizations:z.object({name:z.string(),time_zone:z.string().default(workspaceTimeZone),plan:z.unknown().optional()})});
  return model.array().parse(data).map(({organization_id,role,organizations}):{
    id:string;role:z.infer<typeof membership>["role"];name:string;timeZone:string;plan?:OrganizationPlan;
  }=>({
    id:organization_id,role,name:organizations.name,timeZone:organizations.time_zone,
    ...(includePlan ? {plan:organizationPlan(organizations.plan)} : {}),
  }));
}

export async function organizationAccess(id: string, action: "read"|"write"|"delete") {
  const identity = await loadIdentity();
  if (!identity) throw new ApiError("unauthenticated");
  const organizationId = parse(z.uuid(),id);
  const {data,error} = await identity.client.from("organization_members").select("organization_id,role")
    .eq("organization_id",organizationId).eq("user_id",identity.user.id).maybeSingle();
  if (error) throw new ApiError("unavailable");
  if (!data) throw new ApiError("not_found");
  const current = membership.parse(data).role;
  if (action !== "read" && (current === "viewer" || (action === "delete" && current === "member"))) {
    throw new ApiError("forbidden");
  }
  return {client:identity.client, organizationId, userId:identity.user.id};
}
