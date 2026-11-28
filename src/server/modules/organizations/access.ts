import "server-only";
import { z } from "zod";
import { loadIdentity } from "@/lib/auth";
import { ApiError, parse } from "@/server/core/api";

const role = z.enum(["owner","admin","member","viewer"]);
const membership = z.object({ organization_id:z.uuid(),role });

export async function listOrganizations() {
  const identity = await loadIdentity();
  if (!identity) throw new ApiError("unauthenticated");
  const {data,error} = await identity.client.from("organization_members")
    .select("organization_id,role,organizations!inner(name)")
    .eq("user_id",identity.user.id).order("organization_id").limit(50);
  if (error) throw new ApiError("unavailable");
  const model = membership.extend({ organizations:z.object({name:z.string()}) });
  return model.array().parse(data).map(item=>({id:item.organization_id,role:item.role,name:item.organizations.name}));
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
  return {client:identity.client, organizationId};
}
