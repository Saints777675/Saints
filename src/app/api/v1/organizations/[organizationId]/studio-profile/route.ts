import { revalidatePath } from "next/cache";
import { checkOrigin, readJson, respond } from "@/server/core/api";
import {
  readStudioEstablishmentProfile,
  saveStudioEstablishmentProfile,
  saveStudioPixKey,
} from "@/server/modules/organizations/studio-profile";

type Params = { params: Promise<{ organizationId: string }> };

export function GET(_request: Request, { params }: Params) {
  return respond(async () => readStudioEstablishmentProfile((await params).organizationId));
}

export function PUT(request: Request, { params }: Params) {
  return respond(async () => {
    checkOrigin(request);
    const { organizationId } = await params;
    const saved = await saveStudioEstablishmentProfile(organizationId, await readJson(request, 8192));
    revalidatePath("/app/sales/proposals");
    revalidatePath("/app/sales/contacts");
    revalidatePath("/app/settings/workspace");
    return saved;
  });
}

export function PATCH(request: Request, { params }: Params) {
  return respond(async () => {
    checkOrigin(request);
    const { organizationId } = await params;
    const saved = await saveStudioPixKey(organizationId, await readJson(request, 2048));
    revalidatePath("/app/settings/workspace");
    revalidatePath("/app/sales/proposals");
    return saved;
  });
}
