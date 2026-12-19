import { revalidatePath } from "next/cache";
import { checkOrigin, readJson, respond } from "@/server/core/api";
import {
  readAgendaReservation,
  transitionAgendaReservation,
} from "@/server/modules/agenda/reservations";

type Context = { params: Promise<{ organizationId: string; reservationId: string }> };

export async function GET(_request: Request, { params }: Context) {
  const { organizationId, reservationId } = await params;
  return respond(() => readAgendaReservation(organizationId, reservationId));
}

export async function PATCH(request: Request, { params }: Context) {
  const { organizationId, reservationId } = await params;
  return respond(async () => {
    checkOrigin(request);
    const result = await transitionAgendaReservation(
      organizationId,
      reservationId,
      await readJson(request, 8192),
    );
    revalidatePath("/app/agenda");
    revalidatePath("/app");
    return result;
  });
}
