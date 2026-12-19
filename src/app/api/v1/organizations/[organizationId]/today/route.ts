import { revalidatePath } from "next/cache";
import { checkOrigin, readJson, respond } from "@/server/core/api";
import {
  readStudioTodayBoard,
  startServiceAttendance,
} from "@/server/modules/operations/studio-today";

type Context = { params: Promise<{ organizationId: string }> };

export async function GET(request: Request, { params }: Context) {
  const { organizationId } = await params;
  const date = new URL(request.url).searchParams.get("date") ?? undefined;
  return respond(() => readStudioTodayBoard(organizationId, date ? { date } : {}));
}

export async function POST(request: Request, { params }: Context) {
  const { organizationId } = await params;
  return respond(async () => {
    checkOrigin(request);
    const result = await startServiceAttendance(organizationId, await readJson(request, 4096));
    revalidatePath("/app");
    revalidatePath("/app/agenda");
    return result;
  }, 201);
}
