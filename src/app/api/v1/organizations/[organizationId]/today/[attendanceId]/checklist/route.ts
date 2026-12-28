import { revalidatePath } from "next/cache";
import { checkOrigin, readJson, respond } from "@/server/core/api";
import { updateAttendanceChecklist } from "@/server/modules/operations/studio-today";

type Context = { params: Promise<{ organizationId: string; attendanceId: string }> };

export async function PATCH(request: Request, { params }: Context) {
  const { organizationId, attendanceId } = await params;
  return respond(async () => {
    checkOrigin(request);
    const result = await updateAttendanceChecklist(
      organizationId,
      attendanceId,
      await readJson(request, 8192),
    );
    revalidatePath("/app");
    return result;
  });
}
