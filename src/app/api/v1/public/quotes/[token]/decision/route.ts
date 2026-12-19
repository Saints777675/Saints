import { checkOrigin, readJson, respond } from "@/server/core/api";
import { decidePublicStudioQuote } from "@/server/modules/crm/studio-quotes";

export async function POST(request:Request,{params}:{params:Promise<{token:string}>}) {
  const {token} = await params;
  return respond(async()=>{
    checkOrigin(request);
    return decidePublicStudioQuote(token,await readJson(request,256));
  });
}
