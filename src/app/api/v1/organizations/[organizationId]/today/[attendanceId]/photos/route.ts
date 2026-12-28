import { revalidatePath } from "next/cache";
import { ApiError, checkOrigin, respond } from "@/server/core/api";
import { uploadAttendancePhotoRequest } from "@/server/modules/operations/studio-today";

type Context = { params: Promise<{ organizationId: string; attendanceId: string }> };

export async function POST(request: Request, { params }: Context) {
  const { organizationId, attendanceId } = await params;
  return respond(async () => {
    checkOrigin(request);
    const contentLength = Number(request.headers.get("content-length") ?? 0);
    if (Number.isFinite(contentLength) && contentLength > 6_000_000) {
      throw new ApiError("photo_too_large");
    }
    const result = await uploadAttendancePhotoRequest(organizationId, attendanceId, request);
    revalidatePath("/app");
    return result;
  }, 201);
}
