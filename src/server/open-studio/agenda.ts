import { randomUUID } from "node:crypto";
import {
  type AnyRow,
  OPEN_STUDIO_IDS,
  OPEN_STUDIO_ORG_ID,
  OPEN_STUDIO_USER_ID,
  type OpenStudioStore,
  type ReservationEventRow,
  type ReservationRow,
  type RestContext,
  activeSlotStatuses,
  addDaysYmd,
  jsonResponse,
  matchesFilter,
  postgrestRows,
  saoPauloTodayYmd,
} from "./store";

export function seedAgenda(store: OpenStudioStore): void {
  const today = saoPauloTodayYmd();
  const tomorrow = addDaysYmd(today, 1);
  const yesterdayIso = new Date(Date.now() - 86_400_000).toISOString();
  const { boxes, services, contacts, vehicles, quotes, reservations, reservationEvents } = OPEN_STUDIO_IDS;

  const base = {
    organization_id: OPEN_STUDIO_ORG_ID,
    rescheduled_from_id: null,
    revision: 1,
    created_by: OPEN_STUDIO_USER_ID,
    created_at: yesterdayIso,
    updated_at: yesterdayIso,
  };

  const reservationSeeds: ReservationRow[] = [
    {
      ...base, id: reservations.bmw, resource_id: boxes.box1, kind: "reservation", status: "confirmed",
      starts_at: new Date(`${today}T09:00:00-03:00`).toISOString(), ends_at: new Date(`${today}T13:00:00-03:00`).toISOString(),
      contact_id: contacts.rafael, asset_id: vehicles.bmw, service_id: services.polimento, quote_document_id: quotes.rafael,
      service_description: "Lavagem descontaminante, corte leve, refino técnico em 2 etapas e aplicação de vitrificador 9H.",
      operational_notes: "Entregar com revisão de brilho sob luz de inspeção.", block_reason: "",
    },
    {
      ...base, id: reservations.porsche, resource_id: boxes.box2, kind: "reservation", status: "pending_confirmation",
      starts_at: new Date(`${today}T08:00:00-03:00`).toISOString(), ends_at: new Date(`${tomorrow}T18:00:00-03:00`).toISOString(),
      contact_id: contacts.camila, asset_id: vehicles.porsche, service_id: services.ppf, quote_document_id: quotes.camila,
      service_description: "Dia 1: preparação e aplicação de PPF no capô e para-choque. Dia 2: para-lamas, retrovisores e acabamento de bordas.",
      operational_notes: "Conferir temperatura do box antes da aplicação.", block_reason: "",
    },
    {
      ...base, id: reservations.jeep, resource_id: boxes.box3, kind: "reservation", status: "confirmed",
      starts_at: new Date(`${today}T10:00:00-03:00`).toISOString(), ends_at: new Date(`${today}T12:00:00-03:00`).toISOString(),
      contact_id: contacts.bruno, asset_id: vehicles.jeep, service_id: services.lavagem, quote_document_id: null,
      service_description: "Lavagem detalhada com descontaminação de rodas, pincelamento de emblemas e proteção de plásticos.",
      operational_notes: "Cliente busca após o almoço.", block_reason: "",
    },
    {
      ...base, id: reservations.audi, resource_id: boxes.box3, kind: "reservation", status: "confirmed",
      starts_at: new Date(`${today}T14:00:00-03:00`).toISOString(), ends_at: new Date(`${today}T16:00:00-03:00`).toISOString(),
      contact_id: contacts.mariana, asset_id: vehicles.audi, service_id: services.higienizacao, quote_document_id: null,
      service_description: "Higienização completa de bancos, teto e carpetes com aplicação de selante protetor.",
      operational_notes: "", block_reason: "",
    },
    {
      ...base, id: reservations.block, resource_id: boxes.box1, kind: "block", status: "blocked",
      starts_at: new Date(`${today}T14:00:00-03:00`).toISOString(), ends_at: new Date(`${today}T17:00:00-03:00`).toISOString(),
      contact_id: null, asset_id: null, service_id: null, quote_document_id: null, service_description: "",
      operational_notes: "Troca de barras de LED de inspeção de pintura.", block_reason: "Manutenção de iluminação do Box 1",
    },
  ];
  for (const res of reservationSeeds) store.reservations.set(res.id, res);

  const bmwRes = store.reservations.get(reservations.bmw)!;
  const porscheRes = store.reservations.get(reservations.porsche)!;
  const evBase = {
    organization_id: OPEN_STUDIO_ORG_ID, action: "created", actor_id: OPEN_STUDIO_USER_ID,
    previous_status: null, previous_resource_id: null, previous_starts_at: null, previous_ends_at: null, created_at: yesterdayIso,
  };
  const eventSeeds: ReservationEventRow[] = [
    {
      ...evBase, id: reservationEvents.e1, reservation_id: reservations.bmw, next_status: "confirmed",
      next_resource_id: boxes.box1, next_starts_at: bmwRes.starts_at, next_ends_at: bmwRes.ends_at,
      note: "Reserva vinculada ao orçamento aprovado.",
    },
    {
      ...evBase, id: reservationEvents.e2, reservation_id: reservations.porsche, next_status: "pending_confirmation",
      next_resource_id: boxes.box2, next_starts_at: porscheRes.starts_at, next_ends_at: porscheRes.ends_at,
      note: "Aguardando confirmação da recepção.",
    },
  ];
  for (const ev of eventSeeds) store.reservationEvents.set(ev.id, ev);
}

export function hasSlotOverlap(store: OpenStudioStore, org: string, resourceId: string, startsAt: string, endsAt: string, excludeId: string | null = null) {
  const startMs = Date.parse(startsAt);
  const endMs = Date.parse(endsAt);
  for (const item of store.reservations.values()) {
    if (
      item.organization_id === org &&
      item.resource_id === resourceId &&
      item.id !== excludeId &&
      activeSlotStatuses.has(item.status) &&
      Date.parse(item.starts_at) < endMs &&
      Date.parse(item.ends_at) > startMs
    ) {
      return true;
    }
  }
  return false;
}

export async function handleAgendaRest(ctx: RestContext): Promise<Response | null> {
  const { request, method, pathname, searchParams, store } = ctx;
  if (method !== "GET" && method !== "HEAD") return null;

  if (pathname === "/rest/v1/organization_resource_reservations") {
    const orgFilter = searchParams.get("organization_id");
    const idFilter = searchParams.get("id");
    const resourceFilter = searchParams.get("resource_id");
    const quoteFilter = searchParams.get("quote_document_id");
    const kindFilter = searchParams.get("kind");
    const statusFilter = searchParams.get("status");
    const startsFilters = searchParams.getAll("starts_at");
    const endsFilters = searchParams.getAll("ends_at");
    const rows = [...store.reservations.values()]
      .filter(item =>
        matchesFilter(orgFilter, item.organization_id) &&
        matchesFilter(idFilter, item.id) &&
        matchesFilter(resourceFilter, item.resource_id) &&
        matchesFilter(quoteFilter, item.quote_document_id) &&
        matchesFilter(kindFilter, item.kind) &&
        matchesFilter(statusFilter, item.status) &&
        startsFilters.every(f => matchesFilter(f, item.starts_at)) &&
        endsFilters.every(f => matchesFilter(f, item.ends_at)),
      )
      // Cancelamentos permanecem no histórico, mas nunca ocupam a grade da agenda.
      .filter(item => statusFilter || (item.status !== "cancelled" && item.status !== "rescheduled"))
      .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at) || a.id.localeCompare(b.id));
    return postgrestRows(request, method, searchParams, rows);
  }

  if (pathname === "/rest/v1/organization_resource_reservation_events") {
    const orgFilter = searchParams.get("organization_id");
    const resFilter = searchParams.get("reservation_id");
    const rows = [...store.reservationEvents.values()]
      .filter(item => matchesFilter(orgFilter, item.organization_id) && matchesFilter(resFilter, item.reservation_id))
      .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
    return postgrestRows(request, method, searchParams, rows);
  }

  return null;
}

export function handleAgendaRpc(rpcName: string, body: AnyRow, store: OpenStudioStore): Response | null {
  if (rpcName === "create_resource_reservation") {
    const pResourceId = String(body.p_resource_id ?? "");
    const pKind = body.p_kind === "block" ? "block" : "reservation";
    const pStartsAt = String(body.p_starts_at ?? "");
    const pEndsAt = String(body.p_ends_at ?? "");
    if (!pResourceId || !pStartsAt || !pEndsAt || Date.parse(pEndsAt) <= Date.parse(pStartsAt)) {
      return jsonResponse(400, { code: "23514" });
    }
    const box = store.boxes.get(pResourceId);
    if (!box || !box.active) return jsonResponse(404, { code: "P0002" });
    const desc = String(body.p_service_description ?? "").trim();
    const notes = String(body.p_operational_notes ?? "").trim();
    const reason = String(body.p_block_reason ?? "").trim();
    const initialStatus = body.p_initial_status === "confirmed" ? "confirmed" : "pending_confirmation";
    if (pKind === "block") {
      if (!reason) return jsonResponse(400, { code: "23514" });
    } else {
      const contact = store.contacts.get(String(body.p_contact_id ?? ""));
      const asset = store.assets.get(String(body.p_asset_id ?? ""));
      const service = store.services.get(String(body.p_service_id ?? ""));
      if (!contact || !asset || asset.contact_id !== contact.id || !service || !service.active) {
        return jsonResponse(404, { code: "P0002" });
      }
      if (!desc) return jsonResponse(400, { code: "23514" });
    }
    if (hasSlotOverlap(store, OPEN_STUDIO_ORG_ID, pResourceId, pStartsAt, pEndsAt)) {
      return jsonResponse(409, { code: "23P01", message: "exclusion_violation" });
    }
    const id = randomUUID();
    const stamp = new Date().toISOString();
    const status: ReservationRow["status"] = pKind === "block" ? "blocked" : initialStatus;
    const startsIso = new Date(Date.parse(pStartsAt)).toISOString();
    const endsIso = new Date(Date.parse(pEndsAt)).toISOString();
    store.reservations.set(id, {
      id, organization_id: OPEN_STUDIO_ORG_ID, resource_id: pResourceId, kind: pKind, status,
      starts_at: startsIso, ends_at: endsIso,
      contact_id: pKind === "block" ? null : String(body.p_contact_id),
      asset_id: pKind === "block" ? null : String(body.p_asset_id),
      service_id: pKind === "block" ? null : String(body.p_service_id),
      quote_document_id: pKind === "block" ? null : (typeof body.p_quote_document_id === "string" ? body.p_quote_document_id : null),
      service_description: pKind === "block" ? "" : desc, operational_notes: notes,
      block_reason: pKind === "block" ? reason : "", rescheduled_from_id: null,
      revision: 1, created_by: OPEN_STUDIO_USER_ID, created_at: stamp, updated_at: stamp,
    });
    const eventId = randomUUID();
    store.reservationEvents.set(eventId, {
      id: eventId, organization_id: OPEN_STUDIO_ORG_ID, reservation_id: id, action: "created",
      actor_id: OPEN_STUDIO_USER_ID, previous_status: null, next_status: status,
      previous_resource_id: null, next_resource_id: pResourceId, previous_starts_at: null, previous_ends_at: null,
      next_starts_at: startsIso, next_ends_at: endsIso, note: pKind === "block" ? reason : "", created_at: stamp,
    });
    return jsonResponse(200, id);
  }

  if (rpcName === "transition_resource_reservation") {
    const resId = String(body.p_reservation_id ?? "");
    const action = String(body.p_action ?? "");
    const expectedRev = Number(body.p_expected_revision ?? 0);
    const current = store.reservations.get(resId);
    if (!current) return jsonResponse(404, { code: "P0002" });
    if (current.revision !== expectedRev || (!activeSlotStatuses.has(current.status) && !(action === "cancel" && current.status === "no_show"))) {
      return jsonResponse(409, { code: "40001" });
    }
    const stamp = new Date().toISOString();
    const note = String(body.p_note ?? "").trim();

    if (action === "reschedule") {
      const nextStarts = String(body.p_starts_at ?? "");
      const nextEnds = String(body.p_ends_at ?? "");
      const targetResource = typeof body.p_resource_id === "string" && body.p_resource_id ? body.p_resource_id : current.resource_id;
      if (!nextStarts || !nextEnds || Date.parse(nextEnds) <= Date.parse(nextStarts)) {
        return jsonResponse(400, { code: "23514" });
      }
      const targetBox = store.boxes.get(targetResource);
      if (!targetBox || !targetBox.active) {
        return jsonResponse(404, { code: "P0002" });
      }
      if (hasSlotOverlap(store, OPEN_STUDIO_ORG_ID, targetResource, nextStarts, nextEnds, current.id)) {
        return jsonResponse(409, { code: "23P01", message: "exclusion_violation" });
      }
      const startsIso = new Date(Date.parse(nextStarts)).toISOString();
      const endsIso = new Date(Date.parse(nextEnds)).toISOString();
      store.reservations.set(current.id, { ...current, status: "cancelled", revision: current.revision + 1, updated_at: stamp });
      const newId = randomUUID();
      const nextStatus: ReservationRow["status"] = current.kind === "block" ? "blocked" : "pending_confirmation";
      store.reservations.set(newId, {
        ...current, id: newId, resource_id: targetResource, status: nextStatus,
        starts_at: startsIso, ends_at: endsIso, rescheduled_from_id: current.id,
        revision: 1, created_at: stamp, updated_at: stamp,
      });
      return jsonResponse(200, { id: newId, previous_id: current.id, status: nextStatus, revision: 1 });
    }

    if (action === "update_details") {
      const nextDesc = current.kind === "block" ? "" : (body.p_service_description == null ? current.service_description : String(body.p_service_description).trim());
      const nextNotes = body.p_operational_notes == null ? current.operational_notes : String(body.p_operational_notes).trim();
      const nextReason = current.kind === "block" ? (body.p_block_reason == null ? current.block_reason : String(body.p_block_reason).trim()) : "";
      const nextRevision = current.revision + 1;
      store.reservations.set(current.id, {
        ...current, service_description: nextDesc, operational_notes: nextNotes,
        block_reason: nextReason, revision: nextRevision, updated_at: stamp,
      });
      return jsonResponse(200, { id: current.id, status: current.status, revision: nextRevision });
    }

    const nextStatusMap: Record<string, ReservationRow["status"] | undefined> = {
      confirm: current.kind === "reservation" && current.status === "pending_confirmation" ? "confirmed" : undefined,
      start: current.kind === "reservation" && current.status === "confirmed" ? "in_progress" : undefined,
      no_show: current.kind === "reservation" ? "no_show" : undefined,
      complete: current.kind === "reservation" ? "completed" : undefined,
      cancel: "cancelled",
    };
    const nextStatus = nextStatusMap[action];
    if (!nextStatus) return jsonResponse(409, { code: "40001" });
    const nextRevision = current.revision + 1;
    store.reservations.set(current.id, { ...current, status: nextStatus, revision: nextRevision, updated_at: stamp });
    const eventId = randomUUID();
    store.reservationEvents.set(eventId, {
      id: eventId, organization_id: OPEN_STUDIO_ORG_ID, reservation_id: current.id, action: nextStatus,
        actor_id: OPEN_STUDIO_USER_ID, previous_status: current.status, next_status: "cancelled",
      previous_resource_id: null, next_resource_id: null, previous_starts_at: null, previous_ends_at: null,
      next_starts_at: null, next_ends_at: null, note, created_at: stamp,
    });
    return jsonResponse(200, { id: current.id, status: nextStatus, revision: nextRevision });
  }

  return null;
}
