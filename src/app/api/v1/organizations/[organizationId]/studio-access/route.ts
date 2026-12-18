import { checkOrigin, readJson, respond } from "@/server/core/api";
import { manageStudioAccess } from "@/server/modules/organizations/studio-access";

export async function POST(request:Request,{params}:{params:Promise<{organizationId:string}>}) {
  const {organizationId} = await params;
  return respond(async()=>{
    checkOrigin(request);
    return manageStudioAccess(organizationId,await readJson(request,2048));
  });
}
