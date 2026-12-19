import { revalidatePath } from "next/cache";
import { checkOrigin, readJson, respond } from "@/server/core/api";
import { updateMaintenanceReturn } from "@/server/modules/operations/studio-today";

type Context = { params: Promise<{ organizationId: string; returnId: string }> };

export async function PATCH(request: Request, { params }: Context) {
  const { organizationId, returnId } = await params;
  return respond(async () => {
    checkOrigin(request);
    const result = await updateMaintenanceReturn(
      organizationId,
      returnId,
      await readJson(request, 8192),
    );
    revalidatePath("/app");
    revalidatePath("/app/crm/contacts");
    revalidatePath("/app/sales/contacts");
    return result;
  });
}
