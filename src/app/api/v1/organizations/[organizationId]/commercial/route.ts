import { NextRequest } from "next/server";
import { checkOrigin, readJson, respond } from "@/server/core/api";
import { commercialListing, executeCommercial } from "@/server/modules/crm/commercial";

type Context = {params:Promise<{organizationId:string}>};

export async function POST(request:NextRequest, context:Context) {
  const {organizationId}=await context.params;
  return respond(async()=>{
    checkOrigin(request);
    return executeCommercial(organizationId,await readJson(request,225280));
  });
}

export async function PUT(request:NextRequest, context:Context) {
  const {organizationId}=await context.params;
  const {deal,contact,offer}=Object.fromEntries(request.nextUrl.searchParams);
  return respond(async()=>{
    checkOrigin(request);
    return commercialListing(organizationId,await readJson(request),{deal,contact,offer:offer==="1"});
  });
}
