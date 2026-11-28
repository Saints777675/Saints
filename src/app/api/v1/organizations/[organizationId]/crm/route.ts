import { checkOrigin,parse,readJson,respond } from "@/server/core/api";
import { createCrm,crmPage,listCrm } from "@/server/modules/crm/service";

type Context = { params:Promise<{organizationId:string}> };
export function GET(request:Request,{params}:Context){
  return respond(async()=>listCrm((await params).organizationId,parse(crmPage,new URL(request.url).searchParams.get("page")??undefined)));
}
export function POST(request:Request,{params}:Context){
  return respond(async()=>{
    checkOrigin(request);
    return createCrm((await params).organizationId,await readJson(request));
  },201,"crm.created");
}
