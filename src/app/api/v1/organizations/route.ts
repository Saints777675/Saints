import { respond } from "@/server/core/api";
import { listOrganizations } from "@/server/modules/organizations/access";
export function GET(){return respond(listOrganizations);}
