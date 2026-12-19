import { revalidatePath } from "next/cache";
import { checkOrigin, readJson, respond } from "@/server/core/api";
import { advanceServiceAttendance } from "@/server/modules/operations/studio-today";

type Context = { params: Promise<{ organizationId: string; attendanceId: string }> };

export async function PATCH(request: Request, { params }: Context) {
  const { organizationId, attendanceId } = await params;
  return respond(async () => {
    checkOrigin(request);
    const result = await advanceServiceAttendance(
      organizationId,
      attendanceId,
      await readJson(request, 8192),
    );
    revalidatePath("/app");
    revalidatePath("/app/agenda");
    revalidatePath("/app/crm/contacts");
    revalidatePath("/app/sales/contacts");
    return result;
  });
}
