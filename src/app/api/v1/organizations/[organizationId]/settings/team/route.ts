import { checkOrigin, readJson, respond } from "@/server/core/api";
import { editStudioTeam, readStudioTeam } from "@/server/modules/organizations/studio-access";

type Context = {params:Promise<{organizationId:string}>};

export async function GET(_request:Request,{params}:Context) {
  const {organizationId} = await params;
  return respond(()=>readStudioTeam(organizationId));
}

export async function POST(request:Request,{params}:Context) {
  const {organizationId} = await params;
  return respond(async()=>{
    checkOrigin(request);
    return editStudioTeam(organizationId,await readJson(request,1024));
  });
}
