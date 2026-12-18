import "server-only";
import { z } from "zod";
import { loadIdentity } from "@/lib/auth";
import { ApiError, parse } from "@/server/core/api";
import { minuteLimit } from "@/server/core/rate-limit";
import { studioAccessCommand, studioTeam, studioTeamCommand, studioToken } from "@/features/workspace/studio-contract";
import { organizationAccess } from "./access";
import { activateWorkspaceCookie, currentWorkspace } from "./experience";

const attemptInvite = minuteLimit(15);

async function actor() {
  const identity = await loadIdentity();
  if (!identity) throw new ApiError("unauthenticated");
  return identity;
}

function checkRpc(error: {code:string} | null) {
  if (!error) return;
  if (error.code === "42501") throw new ApiError("forbidden");
  if (error.code === "P0002") throw new ApiError("not_found");
  if (["23505","23514"].includes(error.code)) throw new ApiError("conflict");
  if (error.code === "22023") throw new ApiError("invalid");
  throw new ApiError("unavailable");
}

async function teamAccess(id:string) {
  const access = await organizationAccess(id,"settings");
  const workspace = await currentWorkspace(id);
  if (!workspace?.segment || workspace.role !== "owner") throw new ApiError("forbidden");
  return access;
}

export async function readStudioTeam(id:string) {
  const {client,organizationId} = await teamAccess(id);
  const {data,error} = await client.rpc("read_studio_team",{p_org:organizationId});
  checkRpc(error);
  return studioTeam.parse(data);
}

export async function editStudioTeam(id:string,input:unknown) {
  const {client,organizationId,userId} = await teamAccess(id);
  const command = parse(studioTeamCommand,input);
  if (command.action === "invite") {
    attemptInvite(userId);
    const {data,error} = await client.rpc("invite_studio_member",{p_org:organizationId,p_email:command.email});
    checkRpc(error);
    return {token:studioToken.parse(data)};
  }
  const {data,error} = await client.rpc("deactivate_studio_member",{p_org:organizationId,p_member:command.member});
  checkRpc(error);
  if (data !== true) throw new ApiError("not_found");
  return {deactivated:true};
}

export async function acceptStudioInvite(input:unknown) {
  const {client,user} = await actor();
  const {token} = parse(z.object({token:studioToken}).strict(),input);
  attemptInvite(user.id);
  const {data,error} = await client.rpc("accept_studio_invite",{p_token:token});
  checkRpc(error);
  const id = z.uuid().parse(data);
  await activateWorkspaceCookie(id);
  return {id};
}

export async function isSaintsOperator() {
  const identity = await loadIdentity();
  if (!identity) return false;
  const {data,error} = await identity.client.rpc("is_saints_operator");
  return !error && data === true;
}

export async function manageStudioAccess(id:string,input:unknown) {
  const {client} = await actor();
  const organizationId = parse(z.uuid(),id);
  const command = parse(studioAccessCommand,input);
  const {data,error} = await client.rpc("manage_studio_access",{
    p_org:organizationId, p_action:command.action, p_reason:command.action==="support"?command.reason:null,
  });
  checkRpc(error);
  return z.object({id:z.uuid(),name:z.string(),segment:z.literal("estetica_automotiva")}).parse(data);
}
