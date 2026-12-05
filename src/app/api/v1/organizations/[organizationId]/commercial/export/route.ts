import { checkOrigin, readJson, respond } from "@/server/core/api";
import { commercialExport } from "@/server/modules/crm/commercial";

export async function POST(request:Request,{params}:{params:Promise<{organizationId:string}>}) {
  const {organizationId}=await params;
  let content = "";
  const result=await respond(async()=>{
    checkOrigin(request);
    content=await commercialExport(organizationId,await readJson(request));
    return null;
  });
  if (!result.ok) return result;
  return new Response(content,{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":"attachment; filename=saints-comercial.csv","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
}
