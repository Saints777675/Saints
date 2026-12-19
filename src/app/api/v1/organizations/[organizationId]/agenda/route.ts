import { revalidatePath } from "next/cache";
import { checkOrigin, readJson, respond } from "@/server/core/api";
import {
  createAgendaReservation,
  readAgendaBoard,
  readAgendaFormOptions,
  readAgendaPrefillFromQuote,
} from "@/server/modules/agenda/reservations";

type Context = { params: Promise<{ organizationId: string }> };

export async function GET(request: Request, { params }: Context) {
  const { organizationId } = await params;
  const query = new URL(request.url).searchParams;
  const view = query.get("view") ?? undefined;
  const date = query.get("date") ?? undefined;
  const resourceId = query.get("resourceId") ?? query.get("box") ?? undefined;
  const includeSunday = query.get("includeSunday") === "1" || query.get("includeSunday") === "true" || query.get("sunday") === "1";
  const includeOptions = query.get("includeOptions") === "1" || query.get("includeOptions") === "true";
  const quoteId = query.get("quoteId") ?? query.get("quote") ?? undefined;

  return respond(async () => {
    const [board, options, prefill] = await Promise.all([
      readAgendaBoard(organizationId, {
        ...(view ? { view } : {}),
        ...(date ? { date } : {}),
        ...(resourceId ? { resourceId } : {}),
        includeSunday,
      }),
      includeOptions ? readAgendaFormOptions(organizationId) : Promise.resolve(undefined),
      quoteId ? readAgendaPrefillFromQuote(organizationId, quoteId) : Promise.resolve(undefined),
    ]);
    return {
      ...board,
      ...(options ? { options } : {}),
      ...(prefill ? { prefill } : {}),
    };
  });
}

export async function POST(request: Request, { params }: Context) {
  const { organizationId } = await params;
  return respond(async () => {
    checkOrigin(request);
    const result = await createAgendaReservation(organizationId, await readJson(request, 16_384));
    revalidatePath("/app/agenda");
    revalidatePath("/app");
    return result;
  }, 201);
}
