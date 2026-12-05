import { checkOrigin, readJson, respond } from "@/server/core/api";
import { editWorkspaceExperience, searchWorkspace, workspaceExperience } from "@/server/modules/organizations/experience";

type Context = { params:Promise<{organizationId:string}> };

export async function GET(request:Request,{params}:Context) {
  const {organizationId} = await params;
  const query = new URL(request.url).searchParams;
  return respond(()=>workspaceExperience(organizationId,query));
}

export async function POST(request:Request,{params}:Context) {
  const {organizationId} = await params;
  return respond(async()=>{
    checkOrigin(request);
    return searchWorkspace(organizationId,await readJson(request,1024));
  });
}

export async function PATCH(request:Request,{params}:Context) {
  const {organizationId} = await params;
  return respond(async()=>{
    checkOrigin(request);
    return editWorkspaceExperience(organizationId,await readJson(request,4096));
  });
}
