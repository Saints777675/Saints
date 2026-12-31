import "server-only";
import { z } from "@/lib/validation.mjs";
import { ApiError, parse } from "@/server/core/api";
import { minuteLimit } from "@/server/core/rate-limit";
import { listOrganizations, organizationAccess } from "@/server/modules/organizations/access";
import { readActiveCatalog } from "@/server/modules/organizations/catalog";
import { addCalendarDays, workspaceDate, workspaceTimeZone } from "@/features/crm/follow-ups";
import type { StudioQuoteRow } from "@/features/commercial/studio-quote-contract";
import {
  agendaQuerySchema,
  agendaWeekBounds,
  createReservationSchema,
  transitionReservationSchema,
  type AgendaApprovedQuoteOption,
  type AgendaAssetOption,
  type AgendaContactOption,
  type AgendaFormOptions,
  type AgendaQuotePrefill,
  type AgendaReservation,
  type AgendaSnapshot,
  type CreateReservationResult,
  type ReservationEvent,
  type ReservationKind,
  type ReservationStatus,
  type TransitionReservationResult,
} from "@/features/agenda/agenda-contract";

const limitRead = minuteLimit(120);
const limitWrite = minuteLimit(60);

const reservationColumns =
  "id,organization_id,resource_id,kind,status,starts_at,ends_at,contact_id,asset_id,service_id,quote_document_id,service_description,operational_notes,block_reason,rescheduled_from_id,revision,created_at,updated_at";
const eventColumns =
  "id,reservation_id,action,actor_id,previous_status,next_status,previous_resource_id,next_resource_id,previous_starts_at,previous_ends_at,next_starts_at,next_ends_at,note,created_at";

type RawReservationRow = {
  id: string;
  organization_id: string;
  resource_id: string;
  kind: ReservationKind;
  status: ReservationStatus;
  starts_at: string;
  ends_at: string;
  contact_id: string | null;
  asset_id: string | null;
  service_id: string | null;
  quote_document_id: string | null;
  service_description: string;
  operational_notes: string;
  block_reason: string;
  rescheduled_from_id: string | null;
  revision: number;
  created_at: string;
  updated_at: string;
};

type RawResourceRow = { id: string; name: string };
type RawServiceRow = {
  id: string;
  name: string;
  duration_value: number | string;
  duration_unit: "hours" | "days";
};
type RawContactRow = { id: string; name: string; phone: string };
type RawAssetRow = { id: string; contact_id: string; brand: string; model: string; identifier: string };
type RawQuoteSummary = { id: string; title: string; status: string };

type DataClient = Awaited<ReturnType<typeof organizationAccess>>["client"];

function verifiedAgenda<T>({ data, error }: { data: T; error: { code?: string } | null }): T {
  if (!error) return data;
  if (error.code === "23P01") throw new ApiError("slot_conflict");
  if (error.code === "P0422") throw new ApiError("quote_not_approved");
  if (error.code === "42501") throw new ApiError("forbidden");
  if (error.code === "P0002" || error.code === "23503") throw new ApiError("not_found");
  if (error.code === "40001") throw new ApiError("reservation_conflict");
  if (error.code && ["23505", "40P01"].includes(error.code)) throw new ApiError("conflict");
  if (error.code && ["23514", "22008", "22P02", "23502"].includes(error.code)) {
    throw new ApiError("invalid");
  }
  throw new ApiError("unavailable");
}

async function agendaAccess(org: string, mode: "read" | "write") {
  const access = await organizationAccess(org, mode, true);
  if (access.segment !== "estetica_automotiva") throw new ApiError("forbidden");
  const spaces = await listOrganizations();
  const space = spaces.find(entry => entry.id === access.organizationId);
  const canWrite = space?.role === "owner" || space?.role === "member";
  if (mode === "write" && !canWrite) throw new ApiError("forbidden");
  return {
    ...access,
    timeZone: space?.timeZone ?? workspaceTimeZone,
    canWrite,
  };
}

function zonedMidnightIso(date: string, timeZone: string): string {
  const [year, month, day] = date.split("-").map(Number);
  const guess = Date.UTC(year, month - 1, day, 0, 0, 0);
  const localAsUtc = (ms: number) => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).formatToParts(new Date(ms));
    const readPart = (type: string) => Number(parts.find(part => part.type === type)?.value ?? 0);
    return Date.UTC(
      readPart("year"),
      readPart("month") - 1,
      readPart("day"),
      readPart("hour"),
      readPart("minute"),
      readPart("second"),
    );
  };
  let target = guess - (localAsUtc(guess) - guess);
  target = target - (localAsUtc(target) - guess);
  return new Date(target).toISOString();
}

function uniqueIds(values: Array<string | null | undefined>): string[] {
  return [...new Set(values.filter((value): value is string => Boolean(value)))];
}

function quoteLinesDescription(quote: Pick<StudioQuoteRow, "title" | "quote_details">): string {
  const lines = quote.quote_details.lines
    .map(line => {
      const qty = line.quantity > 1 ? `${line.quantity}× ` : "";
      const detail = line.description.trim();
      return detail ? `${qty}${line.name} — ${detail}` : `${qty}${line.name}`;
    })
    .filter(Boolean);
  const combined = lines.join("; ").trim();
  return (combined || quote.title).slice(0, 1200);
}

async function hydrateReservations(
  client: DataClient,
  organizationId: string,
  rows: RawReservationRow[],
): Promise<AgendaReservation[]> {
  if (!rows.length) return [];

  const reservationIds = uniqueIds(rows.map(row => row.id));
  const resourceIds = uniqueIds(rows.map(row => row.resource_id));
  const contactIds = uniqueIds(rows.map(row => row.contact_id));
  const assetIds = uniqueIds(rows.map(row => row.asset_id));
  const serviceIds = uniqueIds(rows.map(row => row.service_id));
  const quoteIds = uniqueIds(rows.map(row => row.quote_document_id));

  const [eventsRes, resourcesRes, servicesRes, contactsRes, assetsRes, quotesRes] = await Promise.all([
    client
      .from("organization_resource_reservation_events")
      .select(eventColumns)
      .eq("organization_id", organizationId)
      .in("reservation_id", reservationIds)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .overrideTypes<ReservationEvent[], { merge: false }>(),
    client
      .from("organization_schedulable_resources")
      .select("id,name")
      .eq("organization_id", organizationId)
      .in("id", resourceIds)
      .overrideTypes<RawResourceRow[], { merge: false }>(),
    serviceIds.length
      ? client
          .from("organization_service_catalog")
          .select("id,name,duration_value,duration_unit")
          .eq("organization_id", organizationId)
          .in("id", serviceIds)
          .overrideTypes<RawServiceRow[], { merge: false }>()
      : Promise.resolve({ data: [] as RawServiceRow[], error: null }),
    contactIds.length
      ? client
          .from("commercial_contacts")
          .select("id,name,phone")
          .eq("organization_id", organizationId)
          .in("id", contactIds)
          .overrideTypes<RawContactRow[], { merge: false }>()
      : Promise.resolve({ data: [] as RawContactRow[], error: null }),
    assetIds.length
      ? client
          .from("customer_assets")
          .select("id,contact_id,brand,model,identifier")
          .eq("organization_id", organizationId)
          .in("id", assetIds)
          .overrideTypes<RawAssetRow[], { merge: false }>()
      : Promise.resolve({ data: [] as RawAssetRow[], error: null }),
    quoteIds.length
      ? client
          .from("studio_quote_listing")
          .select("id,title,status")
          .eq("organization_id", organizationId)
          .in("id", quoteIds)
          .overrideTypes<RawQuoteSummary[], { merge: false }>()
      : Promise.resolve({ data: [] as RawQuoteSummary[], error: null }),
  ]);

  const events = verifiedAgenda(eventsRes) ?? [];
  const resources = new Map((verifiedAgenda(resourcesRes) ?? []).map(item => [item.id, item]));
  const services = new Map((verifiedAgenda(servicesRes) ?? []).map(item => [item.id, item]));
  const contacts = new Map((verifiedAgenda(contactsRes) ?? []).map(item => [item.id, item]));
  const assets = new Map((verifiedAgenda(assetsRes) ?? []).map(item => [item.id, item]));
  const quotes = new Map((verifiedAgenda(quotesRes) ?? []).map(item => [item.id, item]));

  const eventsByReservation = new Map<string, ReservationEvent[]>();
  for (const event of events) {
    const list = eventsByReservation.get(event.reservation_id) ?? [];
    list.push(event);
    eventsByReservation.set(event.reservation_id, list);
  }

  return rows.map(row => {
    const resource = resources.get(row.resource_id);
    const contact = row.contact_id ? contacts.get(row.contact_id) : undefined;
    const asset = row.asset_id ? assets.get(row.asset_id) : undefined;
    const service = row.service_id ? services.get(row.service_id) : undefined;
    const quote = row.quote_document_id ? quotes.get(row.quote_document_id) : undefined;

    return {
      id: row.id,
      organization_id: row.organization_id,
      resource_id: row.resource_id,
      resource_name: resource?.name ?? "Box arquivado",
      kind: row.kind,
      status: row.status,
      starts_at: row.starts_at,
      ends_at: row.ends_at,
      contact_id: row.contact_id,
      contact_name: contact?.name ?? null,
      contact_phone: contact?.phone ?? null,
      asset_id: row.asset_id,
      vehicle_brand: asset?.brand ?? null,
      vehicle_model: asset?.model ?? null,
      vehicle_plate: asset?.identifier ?? null,
      service_id: row.service_id,
      service_name: service?.name ?? null,
      service_duration_value: service ? Number(service.duration_value) : null,
      service_duration_unit: service?.duration_unit ?? null,
      quote_document_id: row.quote_document_id,
      quote_title: quote?.title ?? null,
      quote_status: quote?.status ?? null,
      service_description: row.service_description,
      operational_notes: row.operational_notes,
      block_reason: row.block_reason,
      rescheduled_from_id: row.rescheduled_from_id,
      revision: row.revision,
      created_at: row.created_at,
      updated_at: row.updated_at,
      events: eventsByReservation.get(row.id) ?? [],
    };
  });
}

export async function readAgendaBoard(org: string, rawQuery: unknown = {}): Promise<AgendaSnapshot> {
  const query = parse(agendaQuerySchema, rawQuery);
  const { client, organizationId, userId, timeZone, canWrite } = await agendaAccess(org, "read");
  limitRead(userId);

  const date = query.date ?? workspaceDate(timeZone);
  const bounds =
    query.view === "week"
      ? agendaWeekBounds(date, query.includeSunday)
      : { start: date, end: date, days: [date] };

  const windowStartIso = zonedMidnightIso(bounds.start, timeZone);
  const windowEndIso = zonedMidnightIso(addCalendarDays(bounds.end, 1), timeZone);

  let reservationQuery = client
    .from("organization_resource_reservations")
    .select(reservationColumns)
    .eq("organization_id", organizationId)
    .lt("starts_at", windowEndIso)
    .gt("ends_at", windowStartIso);

  if (query.resourceId) {
    reservationQuery = reservationQuery.eq("resource_id", query.resourceId);
  }

  // Cancelamentos e versões antigas de reagendamento continuam consultáveis pelo
  // histórico, mas não são reservas operacionais e não devem aparecer na grade.
  reservationQuery = reservationQuery
    .neq("status", "cancelled")
    .neq("status", "rescheduled");

  const [resources, reservationsRes] = await Promise.all([
    readActiveCatalog(organizationId, "boxes"),
    reservationQuery
      .order("starts_at", { ascending: true })
      .order("id", { ascending: true })
      .limit(500)
      .overrideTypes<RawReservationRow[], { merge: false }>(),
  ]);

  const rawRows = verifiedAgenda(reservationsRes) ?? [];
  const reservations = await hydrateReservations(client, organizationId, rawRows);

  return {
    organizationId,
    timeZone,
    view: query.view,
    date,
    rangeStart: bounds.start,
    rangeEnd: bounds.end,
    includeSunday: query.includeSunday,
    resourceId: query.resourceId ?? null,
    canWrite,
    resources: resources.map(box => ({
      id: box.id,
      name: box.name,
      description: box.description,
      display_order: box.display_order,
      active: box.active,
    })),
    reservations,
  };
}

export async function readAgendaReservation(
  org: string,
  rawReservationId: string,
): Promise<AgendaReservation> {
  const reservationId = parse(z.uuid(), rawReservationId);
  const { client, organizationId, userId } = await agendaAccess(org, "read");
  limitRead(userId);

  const result = await client
    .from("organization_resource_reservations")
    .select(reservationColumns)
    .eq("organization_id", organizationId)
    .eq("id", reservationId)
    .maybeSingle()
    .overrideTypes<RawReservationRow | null, { merge: false }>();

  const row = verifiedAgenda(result);
  if (!row) throw new ApiError("not_found");
  const [hydrated] = await hydrateReservations(client, organizationId, [row]);
  return hydrated;
}

export async function readAgendaFormOptions(org: string): Promise<AgendaFormOptions> {
  const { client, organizationId, userId } = await agendaAccess(org, "read");
  limitRead(userId);

  const [boxes, services, contactsRes, assetsRes, quotesRes] = await Promise.all([
    readActiveCatalog(organizationId, "boxes"),
    readActiveCatalog(organizationId, "services"),
    client
      .from("commercial_contacts")
      .select("id,name,phone")
      .eq("organization_id", organizationId)
      .is("archived_at", null)
      .order("name", { ascending: true })
      .limit(100)
      .overrideTypes<RawContactRow[], { merge: false }>(),
    client
      .from("customer_assets")
      .select("id,contact_id,brand,model,identifier")
      .eq("organization_id", organizationId)
      .order("identifier", { ascending: true })
      .limit(300)
      .overrideTypes<RawAssetRow[], { merge: false }>(),
    client
      .from("studio_quote_listing")
      .select("id,title,contact_id,quote_asset_id,status,client_name,total_cents,quote_details")
      .eq("organization_id", organizationId)
      .eq("status", "approved")
      .order("created_at", { ascending: false })
      .limit(50)
      .overrideTypes<StudioQuoteRow[], { merge: false }>(),
  ]);

  const contactsRaw = verifiedAgenda(contactsRes) ?? [];
  const assetsRaw = verifiedAgenda(assetsRes) ?? [];
  const quotesRaw = verifiedAgenda(quotesRes) ?? [];

  const assetsByContact = new Map<string, AgendaAssetOption[]>();
  for (const asset of assetsRaw) {
    const list = assetsByContact.get(asset.contact_id) ?? [];
    list.push(asset);
    assetsByContact.set(asset.contact_id, list);
  }

  const contacts: AgendaContactOption[] = contactsRaw.map(contact => ({
    id: contact.id,
    name: contact.name,
    phone: contact.phone,
    assets: assetsByContact.get(contact.id) ?? [],
  }));

  const activeServiceMap = new Map(services.map(service => [service.id, service]));

  const approvedQuotes: AgendaApprovedQuoteOption[] = quotesRaw.map(quote => {
    const primaryLine = quote.quote_details.lines[0];
    const activeService = primaryLine ? activeServiceMap.get(primaryLine.service) : undefined;
    return {
      id: quote.id,
      title: quote.title,
      contact_id: quote.contact_id,
      client_name: quote.client_name,
      asset_id: quote.quote_asset_id,
      vehicle_brand: quote.quote_details.vehicle.brand,
      vehicle_model: quote.quote_details.vehicle.model,
      vehicle_plate: quote.quote_details.vehicle.plate,
      primary_service_id: activeService?.id ?? null,
      primary_service_name: activeService?.name ?? primaryLine?.name ?? null,
      total_cents: quote.total_cents,
      suggested_description: quoteLinesDescription(quote),
    };
  });

  return {
    resources: boxes.map(box => ({
      id: box.id,
      name: box.name,
      description: box.description,
      display_order: box.display_order,
      active: box.active,
    })),
    services: services.map(service => ({
      id: service.id,
      name: service.name,
      duration_value: Number(service.duration_value),
      duration_unit: service.duration_unit,
      base_price_cents: service.base_price_cents,
    })),
    contacts,
    approvedQuotes,
  };
}

export async function readAgendaPrefillFromQuote(
  org: string,
  rawQuoteId: string,
): Promise<AgendaQuotePrefill> {
  const quoteId = parse(z.uuid(), rawQuoteId);
  const { client, organizationId, userId } = await agendaAccess(org, "read");
  limitRead(userId);

  const quoteRes = await client
    .from("studio_quote_listing")
    .select(
      "id,title,contact_id,quote_asset_id,current_version,created_at,quote_sent_at,quote_decided_at,quote_expires_at,status,client_name,expires_on,total_cents,quote_details",
    )
    .eq("organization_id", organizationId)
    .eq("id", quoteId)
    .maybeSingle()
    .overrideTypes<StudioQuoteRow | null, { merge: false }>();

  const quote = verifiedAgenda(quoteRes);
  if (!quote) throw new ApiError("not_found");
  if (quote.status !== "approved") throw new ApiError("quote_not_approved");

  const primaryLine = quote.quote_details.lines[0];
  const [contactRes, services] = await Promise.all([
    client
      .from("commercial_contacts")
      .select("id,name,phone")
      .eq("organization_id", organizationId)
      .eq("id", quote.contact_id)
      .maybeSingle()
      .overrideTypes<RawContactRow | null, { merge: false }>(),
    readActiveCatalog(organizationId, "services"),
  ]);

  const contact = verifiedAgenda(contactRes);
  const matchedService = primaryLine
    ? services.find(item => item.id === primaryLine.service)
    : undefined;

  return {
    quote_document_id: quote.id,
    quote_title: quote.title,
    quote_status: "approved",
    contact_id: quote.contact_id,
    contact_name: contact?.name ?? quote.client_name,
    contact_phone: contact?.phone ?? "",
    asset_id: quote.quote_asset_id,
    vehicle_brand: quote.quote_details.vehicle.brand,
    vehicle_model: quote.quote_details.vehicle.model,
    vehicle_plate: quote.quote_details.vehicle.plate,
    service_id: matchedService?.id ?? null,
    service_name: matchedService?.name ?? primaryLine?.name ?? null,
    service_duration_value: matchedService ? Number(matchedService.duration_value) : null,
    service_duration_unit: matchedService?.duration_unit ?? null,
    service_description: quoteLinesDescription(quote),
  };
}

export async function createAgendaReservation(
  org: string,
  rawInput: unknown,
): Promise<CreateReservationResult> {
  const { client, organizationId, userId } = await agendaAccess(org, "write");
  limitWrite(userId);
  const command = parse(createReservationSchema, rawInput);

  const rpcArgs =
    command.kind === "block"
      ? {
          p_org: organizationId,
          p_resource_id: command.resource_id,
          p_kind: "block",
          p_starts_at: command.starts_at,
          p_ends_at: command.ends_at,
          p_contact_id: null,
          p_asset_id: null,
          p_service_id: null,
          p_quote_document_id: null,
          p_service_description: "",
          p_operational_notes: command.operational_notes,
          p_block_reason: command.block_reason,
          p_initial_status: "pending_confirmation",
        }
      : {
          p_org: organizationId,
          p_resource_id: command.resource_id,
          p_kind: "reservation",
          p_starts_at: command.starts_at,
          p_ends_at: command.ends_at,
          p_contact_id: command.contact_id,
          p_asset_id: command.asset_id,
          p_service_id: command.service_id,
          p_quote_document_id: command.quote_document_id ?? null,
          p_service_description: command.service_description,
          p_operational_notes: command.operational_notes,
          p_block_reason: "",
          p_initial_status: command.initial_status,
        };

  const id = parse(
    z.uuid(),
    verifiedAgenda(await client.rpc("create_resource_reservation", rpcArgs)),
  );
  const reservation = await readAgendaReservation(organizationId, id);
  return { id, reservation };
}

const transitionRpcResult = z.strictObject({
  id: z.uuid(),
  previous_id: z.uuid().optional(),
  status: z.string(),
  revision: z.int().positive(),
});

export async function transitionAgendaReservation(
  org: string,
  rawReservationId: string,
  rawInput: unknown,
): Promise<TransitionReservationResult> {
  const reservationId = parse(z.uuid(), rawReservationId);
  const { client, organizationId, userId } = await agendaAccess(org, "write");
  limitWrite(userId);
  const command = parse(transitionReservationSchema, rawInput);

  const rpcArgs = {
    p_org: organizationId,
    p_reservation_id: reservationId,
    p_action: command.action,
    p_expected_revision: command.expected_revision,
    p_resource_id: command.action === "reschedule" ? (command.resource_id ?? null) : null,
    p_starts_at: command.action === "reschedule" ? command.starts_at : null,
    p_ends_at: command.action === "reschedule" ? command.ends_at : null,
    p_service_description:
      command.action === "update_details" ? (command.service_description ?? null) : null,
    p_operational_notes:
      command.action === "update_details" ? (command.operational_notes ?? null) : null,
    p_block_reason: command.action === "update_details" ? (command.block_reason ?? null) : null,
    p_note: command.note,
  };

  const outcome = parse(
    transitionRpcResult,
    verifiedAgenda(await client.rpc("transition_resource_reservation", rpcArgs)),
  );
  const reservation = await readAgendaReservation(organizationId, outcome.id);
  return {
    id: outcome.id,
    ...(outcome.previous_id ? { previous_id: outcome.previous_id } : {}),
    reservation,
  };
}
