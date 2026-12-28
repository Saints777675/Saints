import { revalidatePath } from "next/cache";
import { checkOrigin, errorResponse, respond } from "@/server/core/api";
import {
  deleteAttendancePhoto,
  readAttendancePhoto,
} from "@/server/modules/operations/studio-today";

type Context = {
  params: Promise<{ organizationId: string; attendanceId: string; photoId: string }>;
};

export async function GET(request: Request, { params }: Context) {
  const { organizationId, attendanceId, photoId } = await params;
  const requestId = crypto.randomUUID();
  const started = performance.now();
  try {
    const searchParams = new URL(request.url).searchParams;
    return await readAttendancePhoto(organizationId, attendanceId, photoId, searchParams);
  } catch (error) {
    return errorResponse(error, requestId, Math.round(performance.now() - started));
  }
}

export async function DELETE(request: Request, { params }: Context) {
  const { organizationId, attendanceId, photoId } = await params;
  return respond(async () => {
    checkOrigin(request);
    const result = await deleteAttendancePhoto(organizationId, attendanceId, photoId);
    revalidatePath("/app");
    return result;
  });
}
