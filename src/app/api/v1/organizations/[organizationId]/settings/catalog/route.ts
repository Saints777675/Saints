import { z } from "zod";
import { checkOrigin, parse, readJson, respond } from "@/server/core/api";
import { readCatalogSettings, writeCatalogSettings } from "@/server/modules/organizations/catalog";

type Context = {params:Promise<{organizationId:string}>};
const page = z.coerce.number().int().min(1).max(500).default(1);

export async function GET(request:Request,{params}:Context) {
  const {organizationId} = await params;
  const query = new URL(request.url).searchParams;
  return respond(()=>readCatalogSettings(organizationId,
    parse(page,query.get("services")??undefined),parse(page,query.get("boxes")??undefined)));
}

export async function POST(request:Request,{params}:Context) {
  const {organizationId} = await params;
  return respond(async()=>{
    checkOrigin(request);
    return writeCatalogSettings(organizationId,await readJson(request,2048));
  });
}
