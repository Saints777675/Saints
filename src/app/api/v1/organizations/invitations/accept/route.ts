import { checkOrigin, readJson, respond } from "@/server/core/api";
import { acceptStudioInvite } from "@/server/modules/organizations/studio-access";

export function POST(request:Request) {
  return respond(async()=>{
    checkOrigin(request);
    return acceptStudioInvite(await readJson(request,1024));
  });
}
