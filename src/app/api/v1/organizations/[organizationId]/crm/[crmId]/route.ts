import { checkOrigin,readJson,respond } from "@/server/core/api";
import { deleteCrm,updateCrm } from "@/server/modules/crm/service";

type Context = { params:Promise<{organizationId:string;crmId:string}> };
export function PATCH(request:Request,{params}:Context){
  return respond(async()=>{
    checkOrigin(request);
    const {organizationId,crmId}=await params;
    return updateCrm(organizationId,crmId,await readJson(request));
  },200,"crm.updated");
}
export function DELETE(request:Request,{params}:Context){
  return respond(async()=>{
    checkOrigin(request);
    const {organizationId,crmId}=await params;
    return deleteCrm(organizationId,crmId,await readJson(request,256));
  },200,"crm.deleted");
}
