import "server-only";
import { z } from "@/lib/validation.mjs";
import { ApiError, parse } from "@/server/core/api";
import { minuteLimit } from "@/server/core/rate-limit";
import { listOrganizations, organizationAccess } from "@/server/modules/organizations/access";
import { readActiveCatalog } from "@/server/modules/organizations/catalog";
import { addCalendarDays, workspaceDate, workspaceTimeZone } from "@/features/crm/follow-ups";
import {
  advanceAttendanceBaseSchema,
  returnsQuerySchema,
  startAttendanceSchema,
  todayQuerySchema,
  updateReturnSchema,
  type AdvanceAttendanceResult,
  type AttendanceStage,
  type MaintenanceReturnStatus,
  type StartAttendanceResult,
  type StudioMaintenanceReturn,
  type StudioReturnsSnapshot,
  type StudioServiceAttendance,
  type StudioTodayBox,
  type StudioTodayEntry,
  type StudioTodaySnapshot,
  type UpdateReturnResult,
} from "@/features/operations/studio-today-contract";

const limitRead = minuteLimit(120);
const limitWrite = minuteLimit(60);

const reservationColumns =
  "id,organization_id,resource_id,kind,status,starts_at,ends_at,contact_id,asset_id,service_id,service_description,operational_notes,revision";
const attendanceColumns =
  "id,organization_id,reservation_id,resource_id,contact_id,asset_id,service_id,service_name,service_description,stage,arrived_at,started_at,ready_at,delivered_at,next_maintenance_on,skip_maintenance_reason,revision,created_at,updated_at";
const returnColumns =
  "id,organization_id,attendance_id,contact_id,asset_id,service_id,service_name,due_on,status,contacted_at,completed_at,generated_reservation,generated_reservation_id,notes,revision,created_at,updated_at";

type RawReservationRow = {
  id: string;
  organization_id: string;
  resource_id: string;
  kind: "reservation" | "block";
  status: string;
  starts_at: string;
  ends_at: string;
  contact_id: string | null;
  asset_id: string | null;
  service_id: string | null;
  service_description: string;
  operational_notes: string;
  revision: number;
};

type RawAttendanceRow = {
  id: string;
  organization_id: string;
  reservation_id: string;
  resource_id: string;
  contact_id: string;
  asset_id: string;
  service_id: string;
  service_name: string;
  service_description: string;
  stage: AttendanceStage;
  arrived_at: string;
  started_at: string | null;
  ready_at: string | null;
  delivered_at: string | null;
  next_maintenance_on: string | null;
  skip_maintenance_reason: string;
  revision: number;
  created_at: string;
  updated_at: string;
};

type RawReturnRow = {
  id: string;
  organization_id: string;
  attendance_id: string;
  contact_id: string;
  asset_id: string;
  service_id: string;
  service_name: string;
  due_on: string;
  status: MaintenanceReturnStatus;
  contacted_at: string | null;
  completed_at: string | null;
  generated_reservation: boolean;
  generated_reservation_id: string | null;
  notes: string;
  revision: number;
  created_at: string;
  updated_at: string;
};

type RawResourceRow = { id: string; name: string; description: string; display_order: number };
type RawServiceRow = { id: string; name: string };
type RawContactRow = { id: string; name: string; phone: string };
type RawAssetRow = { id: string; contact_id: string; brand: string; model: string; identifier: string };

type DataClient = Awaited<ReturnType<typeof organizationAccess>>["client"];

function verifiedOperations<T>({ data, error }: { data: T; error: { code?: string } | null }): T {
  if (!error) return data;
  if (error.code === "P0422") throw new ApiError("maintenance_date_required");
  if (error.code === "P0409") throw new ApiError("invalid_stage_transition");
  if (error.code === "42501") throw new ApiError("forbidden");
  if (error.code === "P0002" || error.code === "23503") throw new ApiError("not_found");
  if (error.code && ["23505", "40001", "40P01"].includes(error.code)) throw new ApiError("conflict");
  if (error.code && ["23514", "22008", "22P02", "23502"].includes(error.code)) {
    throw new ApiError("invalid");
  }
  throw new ApiError("unavailable");
}

async function studioOperationsAccess(org: string, mode: "read" | "write") {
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

async function fetchLookupMaps(
  client: DataClient,
  organizationId: string,
  ids: {
    resourceIds?: string[];
    serviceIds?: string[];
    contactIds?: string[];
    assetIds?: string[];
  },
) {
  const resourceIds = uniqueIds(ids.resourceIds ?? []);
  const serviceIds = uniqueIds(ids.serviceIds ?? []);
  const contactIds = uniqueIds(ids.contactIds ?? []);
  const assetIds = uniqueIds(ids.assetIds ?? []);

  const [resourcesRes, servicesRes, contactsRes, assetsRes] = await Promise.all([
    resourceIds.length
      ? client
          .from("organization_schedulable_resources")
          .select("id,name,description,display_order")
          .eq("organization_id", organizationId)
          .in("id", resourceIds)
          .overrideTypes<RawResourceRow[], { merge: false }>()
      : Promise.resolve({ data: [] as RawResourceRow[], error: null }),
    serviceIds.length
      ? client
          .from("organization_service_catalog")
          .select("id,name")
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
  ]);

  return {
    resources: new Map((verifiedOperations(resourcesRes) ?? []).map(item => [item.id, item])),
    services: new Map((verifiedOperations(servicesRes) ?? []).map(item => [item.id, item])),
    contacts: new Map((verifiedOperations(contactsRes) ?? []).map(item => [item.id, item])),
    assets: new Map((verifiedOperations(assetsRes) ?? []).map(item => [item.id, item])),
  };
}

function hydrateAttendanceRow(
  row: RawAttendanceRow,
  maps: {
    resources: Map<string, RawResourceRow>;
    contacts: Map<string, RawContactRow>;
    assets: Map<string, RawAssetRow>;
  },
): StudioServiceAttendance {
  const resource = maps.resources.get(row.resource_id);
  const contact = maps.contacts.get(row.contact_id);
  const asset = maps.assets.get(row.asset_id);
  return {
    id: row.id,
    organization_id: row.organization_id,
    reservation_id: row.reservation_id,
    resource_id: row.resource_id,
    resource_name: resource?.name ?? "Box arquivado",
    contact_id: row.contact_id,
    contact_name: contact?.name ?? "Cliente",
    contact_phone: contact?.phone ?? "",
    asset_id: row.asset_id,
    vehicle_brand: asset?.brand ?? "",
    vehicle_model: asset?.model ?? "",
    vehicle_plate: asset?.identifier ?? "",
    service_id: row.service_id,
    service_name: row.service_name,
    service_description: row.service_description,
    stage: row.stage,
    arrived_at: row.arrived_at,
    started_at: row.started_at,
    ready_at: row.ready_at,
    delivered_at: row.delivered_at,
    next_maintenance_on: row.next_maintenance_on,
    skip_maintenance_reason: row.skip_maintenance_reason,
    revision: row.revision,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function hydrateReturnRow(
  row: RawReturnRow,
  maps: {
    contacts: Map<string, RawContactRow>;
    assets: Map<string, RawAssetRow>;
  },
): StudioMaintenanceReturn {
  const contact = maps.contacts.get(row.contact_id);
  const asset = maps.assets.get(row.asset_id);
  return {
    id: row.id,
    organization_id: row.organization_id,
    attendance_id: row.attendance_id,
    contact_id: row.contact_id,
    contact_name: contact?.name ?? "Cliente",
    contact_phone: contact?.phone ?? "",
    asset_id: row.asset_id,
    vehicle_brand: asset?.brand ?? "",
    vehicle_model: asset?.model ?? "",
    vehicle_plate: asset?.identifier ?? "",
    service_id: row.service_id,
    service_name: row.service_name,
    due_on: row.due_on,
    status: row.status,
    contacted_at: row.contacted_at,
    completed_at: row.completed_at,
    generated_reservation: row.generated_reservation,
    generated_reservation_id: row.generated_reservation_id,
    notes: row.notes,
    revision: row.revision,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

const returnStatusSortRank: Record<MaintenanceReturnStatus, number> = {
  pending: 0,
  contacted: 1,
  completed: 2,
};

function sortReturns(items: StudioMaintenanceReturn[]): StudioMaintenanceReturn[] {
  return [...items].sort((left, right) => {
    const rankDiff = returnStatusSortRank[left.status] - returnStatusSortRank[right.status];
    if (rankDiff !== 0) return rankDiff;
    const dueDiff = left.due_on.localeCompare(right.due_on);
    if (dueDiff !== 0) return dueDiff;
    return left.id.localeCompare(right.id);
  });
}

async function readHydratedAttendance(
  client: DataClient,
  organizationId: string,
  attendanceId: string,
): Promise<StudioServiceAttendance> {
  const result = await client
    .from("organization_service_attendances")
    .select(attendanceColumns)
    .eq("organization_id", organizationId)
    .eq("id", attendanceId)
    .maybeSingle()
    .overrideTypes<RawAttendanceRow | null, { merge: false }>();

  const row = verifiedOperations(result);
  if (!row) throw new ApiError("not_found");

  const maps = await fetchLookupMaps(client, organizationId, {
    resourceIds: [row.resource_id],
    contactIds: [row.contact_id],
    assetIds: [row.asset_id],
  });
  return hydrateAttendanceRow(row, maps);
}

async function readHydratedReturn(
  client: DataClient,
  organizationId: string,
  returnId: string,
): Promise<StudioMaintenanceReturn> {
  const result = await client
    .from("organization_maintenance_returns")
    .select(returnColumns)
    .eq("organization_id", organizationId)
    .eq("id", returnId)
    .maybeSingle()
    .overrideTypes<RawReturnRow | null, { merge: false }>();

  const row = verifiedOperations(result);
  if (!row) throw new ApiError("not_found");

  const maps = await fetchLookupMaps(client, organizationId, {
    contactIds: [row.contact_id],
    assetIds: [row.asset_id],
  });
  return hydrateReturnRow(row, maps);
}

export async function readStudioTodayBoard(
  org: string,
  rawQuery: unknown = {},
): Promise<StudioTodaySnapshot> {
  const query = parse(todayQuerySchema, rawQuery);
  const { client, organizationId, userId, timeZone, canWrite } = await studioOperationsAccess(
    org,
    "read",
  );
  limitRead(userId);

  const date = query.date ?? workspaceDate(timeZone);
  const windowStartIso = zonedMidnightIso(date, timeZone);
  const windowEndIso = zonedMidnightIso(addCalendarDays(date, 1), timeZone);

  const [activeBoxes, reservationsRes, returnsRes] = await Promise.all([
    readActiveCatalog(organizationId, "boxes"),
    client
      .from("organization_resource_reservations")
      .select(reservationColumns)
      .eq("organization_id", organizationId)
      .lt("starts_at", windowEndIso)
      .gt("ends_at", windowStartIso)
      .order("starts_at", { ascending: true })
      .order("id", { ascending: true })
      .limit(200)
      .overrideTypes<RawReservationRow[], { merge: false }>(),
    client
      .from("organization_maintenance_returns")
      .select(returnColumns)
      .eq("organization_id", organizationId)
      .order("due_on", { ascending: true })
      .order("id", { ascending: true })
      .limit(100)
      .overrideTypes<RawReturnRow[], { merge: false }>(),
  ]);

  const rawReservations = (verifiedOperations(reservationsRes) ?? []).filter(
    row => row.kind === "reservation",
  );
  const rawReturns = verifiedOperations(returnsRes) ?? [];

  const pendingConfirmation = rawReservations.filter(
    row => row.status === "pending_confirmation",
  ).length;

  const candidateReservations = rawReservations.filter(
    row => row.status === "confirmed" || row.status === "completed",
  );
  const reservationIds = candidateReservations.map(row => row.id);

  const attendancesRes = reservationIds.length
    ? await client
        .from("organization_service_attendances")
        .select(attendanceColumns)
        .eq("organization_id", organizationId)
        .in("reservation_id", reservationIds)
        .overrideTypes<RawAttendanceRow[], { merge: false }>()
    : { data: [] as RawAttendanceRow[], error: null };

  const rawAttendances = verifiedOperations(attendancesRes) ?? [];
  const attendanceByReservation = new Map(rawAttendances.map(row => [row.reservation_id, row]));

  const visibleReservations = candidateReservations.filter(
    row => row.status === "confirmed" || attendanceByReservation.has(row.id),
  );

  const maps = await fetchLookupMaps(client, organizationId, {
    resourceIds: [
      ...visibleReservations.map(row => row.resource_id),
      ...rawAttendances.map(row => row.resource_id),
    ],
    serviceIds: visibleReservations.map(row => row.service_id).filter(Boolean) as string[],
    contactIds: [
      ...(visibleReservations.map(row => row.contact_id).filter(Boolean) as string[]),
      ...rawReturns.map(row => row.contact_id),
    ],
    assetIds: [
      ...(visibleReservations.map(row => row.asset_id).filter(Boolean) as string[]),
      ...rawReturns.map(row => row.asset_id),
    ],
  });

  const entriesByBox = new Map<string, StudioTodayEntry[]>();
  const summary = {
    vehiclesInBoxes: 0,
    awaitingArrival: 0,
    arrived: 0,
    inProgress: 0,
    readyForDelivery: 0,
    delivered: 0,
    pendingReturns: rawReturns.filter(item => item.status !== "completed").length,
    pendingConfirmation,
  };

  for (const row of visibleReservations) {
    if (!row.contact_id || !row.asset_id || !row.service_id) continue;
    const rawAtt = attendanceByReservation.get(row.id);
    const attendance = rawAtt ? hydrateAttendanceRow(rawAtt, maps) : null;
    const contact = maps.contacts.get(row.contact_id);
    const asset = maps.assets.get(row.asset_id);
    const service = maps.services.get(row.service_id);
    const resource = maps.resources.get(row.resource_id);

    const entry: StudioTodayEntry = {
      reservation_id: row.id,
      resource_id: row.resource_id,
      resource_name: resource?.name ?? "Box arquivado",
      reservation_status: row.status === "completed" ? "completed" : "confirmed",
      reservation_revision: row.revision,
      starts_at: row.starts_at,
      ends_at: row.ends_at,
      contact_id: row.contact_id,
      contact_name: contact?.name ?? "Cliente",
      contact_phone: contact?.phone ?? "",
      asset_id: row.asset_id,
      vehicle_brand: asset?.brand ?? "",
      vehicle_model: asset?.model ?? "",
      vehicle_plate: asset?.identifier ?? "",
      service_id: row.service_id,
      service_name: attendance?.service_name ?? service?.name ?? "Serviço",
      service_description: attendance?.service_description ?? row.service_description,
      operational_notes: row.operational_notes,
      attendance,
    };

    const list = entriesByBox.get(row.resource_id) ?? [];
    list.push(entry);
    entriesByBox.set(row.resource_id, list);

    if (!attendance) {
      summary.vehiclesInBoxes += 1;
      summary.awaitingArrival += 1;
    } else if (attendance.stage === "arrived") {
      summary.vehiclesInBoxes += 1;
      summary.arrived += 1;
    } else if (attendance.stage === "in_progress") {
      summary.vehiclesInBoxes += 1;
      summary.inProgress += 1;
    } else if (attendance.stage === "ready") {
      summary.vehiclesInBoxes += 1;
      summary.readyForDelivery += 1;
    } else if (attendance.stage === "delivered") {
      summary.delivered += 1;
    }
  }

  const boxes: StudioTodayBox[] = activeBoxes.map(box => ({
    id: box.id,
    name: box.name,
    description: box.description,
    display_order: box.display_order,
    entries: entriesByBox.get(box.id) ?? [],
  }));

  const knownBoxIds = new Set(boxes.map(box => box.id));
  for (const [resourceId, entries] of entriesByBox.entries()) {
    if (!knownBoxIds.has(resourceId)) {
      const resource = maps.resources.get(resourceId);
      boxes.push({
        id: resourceId,
        name: resource?.name ?? "Box arquivado",
        description: resource?.description ?? "",
        display_order: resource?.display_order ?? 999,
        entries,
      });
    }
  }

  const returns = sortReturns(rawReturns.map(row => hydrateReturnRow(row, maps)));

  return {
    organizationId,
    timeZone,
    date,
    canWrite,
    boxes,
    returns,
    summary,
  };
}

export async function readStudioMaintenanceReturns(
  org: string,
  rawQuery: unknown = {},
): Promise<StudioReturnsSnapshot> {
  const query = parse(returnsQuerySchema, rawQuery);
  const { client, organizationId, userId, timeZone, canWrite } = await studioOperationsAccess(
    org,
    "read",
  );
  limitRead(userId);

  const today = workspaceDate(timeZone);

  const returnsRes = await client
    .from("organization_maintenance_returns")
    .select(returnColumns)
    .eq("organization_id", organizationId)
    .order("due_on", { ascending: true })
    .order("id", { ascending: true })
    .limit(200)
    .overrideTypes<RawReturnRow[], { merge: false }>();

  const allRaw = verifiedOperations(returnsRes) ?? [];
  const counts = {
    pending: allRaw.filter(row => row.status === "pending").length,
    contacted: allRaw.filter(row => row.status === "contacted").length,
    completed: allRaw.filter(row => row.status === "completed").length,
    total: allRaw.length,
  };

  const filteredRaw = allRaw.filter(row => {
    if (query.status === "all") return true;
    if (query.status === "open") return row.status !== "completed";
    return row.status === query.status;
  });

  const maps = await fetchLookupMaps(client, organizationId, {
    contactIds: filteredRaw.map(row => row.contact_id),
    assetIds: filteredRaw.map(row => row.asset_id),
  });

  const returns = sortReturns(filteredRaw.map(row => hydrateReturnRow(row, maps)));

  return {
    organizationId,
    timeZone,
    today,
    canWrite,
    returns,
    counts,
  };
}

export async function startServiceAttendance(
  org: string,
  rawInput: unknown,
): Promise<StartAttendanceResult> {
  const { client, organizationId, userId } = await studioOperationsAccess(org, "write");
  limitWrite(userId);
  const command = parse(startAttendanceSchema, rawInput);

  const id = parse(
    z.uuid(),
    verifiedOperations(
      await client.rpc("start_service_attendance", {
        org: organizationId,
        reservation: command.reservation_id,
      }),
    ),
  );
  const attendance = await readHydratedAttendance(client, organizationId, id);
  return { id, attendance };
}

const advanceRpcResult = z.strictObject({
  id: z.uuid(),
  stage: z.enum(["arrived", "in_progress", "ready", "delivered"]),
  revision: z.int().positive(),
  maintenance_return_id: z.uuid().nullable(),
});

export async function advanceServiceAttendance(
  org: string,
  rawAttendanceId: string,
  rawInput: unknown,
): Promise<AdvanceAttendanceResult> {
  const attendanceId = parse(z.uuid(), rawAttendanceId);
  const { client, organizationId, userId } = await studioOperationsAccess(org, "write");
  limitWrite(userId);
  const command = parse(advanceAttendanceBaseSchema, rawInput);

  if (
    command.next_stage === "delivered" &&
    !command.next_maintenance_on &&
    !command.skip_maintenance_reason?.trim()
  ) {
    throw new ApiError("maintenance_date_required");
  }

  const outcome = parse(
    advanceRpcResult,
    verifiedOperations(
      await client.rpc("advance_service_attendance", {
        org: organizationId,
        attendance: attendanceId,
        expected_revision: command.expected_revision,
        next_stage: command.next_stage,
        next_maintenance_on:
          command.next_stage === "delivered" ? (command.next_maintenance_on ?? null) : null,
        skip_reason:
          command.next_stage === "delivered" ? (command.skip_maintenance_reason ?? null) : null,
      }),
    ),
  );

  const [attendance, maintenanceReturn] = await Promise.all([
    readHydratedAttendance(client, organizationId, outcome.id),
    outcome.maintenance_return_id
      ? readHydratedReturn(client, organizationId, outcome.maintenance_return_id)
      : Promise.resolve(null),
  ]);

  return {
    id: outcome.id,
    attendance,
    maintenance_return: maintenanceReturn,
  };
}

const updateReturnRpcResult = z.strictObject({
  id: z.uuid(),
  status: z.enum(["pending", "contacted", "completed"]),
  revision: z.int().positive(),
  generated_reservation: z.boolean(),
});

export async function updateMaintenanceReturn(
  org: string,
  rawReturnId: string,
  rawInput: unknown,
): Promise<UpdateReturnResult> {
  const returnId = parse(z.uuid(), rawReturnId);
  const { client, organizationId, userId } = await studioOperationsAccess(org, "write");
  limitWrite(userId);
  const command = parse(updateReturnSchema, rawInput);

  const outcome = parse(
    updateReturnRpcResult,
    verifiedOperations(
      await client.rpc("update_maintenance_return", {
        org: organizationId,
        return_id: returnId,
        expected_revision: command.expected_revision,
        action: command.action,
        generated_reservation:
          command.action === "complete" ? command.generated_reservation : false,
        generated_reservation_id:
          command.action === "complete" ? (command.generated_reservation_id ?? null) : null,
        notes: command.notes ?? null,
      }),
    ),
  );

  const maintenanceReturn = await readHydratedReturn(client, organizationId, outcome.id);
  return {
    id: outcome.id,
    maintenance_return: maintenanceReturn,
  };
}
