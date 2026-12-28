import { randomBytes, randomUUID } from "node:crypto";
import {
  type AnyRow,
  type AttendancePhotoRow,
  type AttendanceRow,
  type MaintenanceReturnRow,
  OPEN_STUDIO_IDS,
  OPEN_STUDIO_ORG_ID,
  OPEN_STUDIO_USER_ID,
  type OpenStudioStore,
  type RestContext,
  addDaysYmd,
  jsonResponse,
  matchesFilter,
  postgrestRows,
  readBody,
  saoPauloTodayYmd,
} from "./store";

const PHOTO_BUCKET = "studio-attendance-photos";
const ALLOWED_PHOTO_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const PHOTO_PATH_PATTERN = /^[0-9a-f-]+(?:\/[0-9a-f-]+)\/(entrada|entrega)\/[0-9a-f-]+\.(jpg|png|webp)$/;

function decodeStoragePath(raw: string): string | null {
  try {
    const decoded = raw
      .split("/")
      .map(segment => decodeURIComponent(segment))
      .join("/");
    if (!decoded || decoded.includes("..")) return null;
    return decoded;
  } catch {
    return null;
  }
}

function createSignedStorageToken(
  store: OpenStudioStore,
  storagePath: string,
  expiresInSeconds: number,
) {
  const token = randomBytes(18).toString("hex");
  const expiresAt = Date.now() + Math.max(1, expiresInSeconds) * 1000;
  const photo = [...store.attendancePhotos.values()].find(
    item => item.storage_path === storagePath,
  );
  store.signedPhotoTokens.set(token, {
    orgId: photo?.organization_id ?? "",
    attendanceId: photo?.attendance_id ?? "",
    photoId: photo?.id ?? "",
    storagePath,
    expiresAt,
  });
  return {
    token,
    expiresAt,
    signedURL: `/object/sign/${PHOTO_BUCKET}/${storagePath}?token=${token}&exp=${expiresAt}`,
  };
}

export function seedToday(store: OpenStudioStore): void {
  const today = saoPauloTodayYmd();
  const in7Days = addDaysYmd(today, 7);
  const in14Days = addDaysYmd(today, 14);
  const yesterdayIso = new Date(Date.now() - 86_400_000).toISOString();
  const morningIso = new Date(`${today}T08:30:00-03:00`).toISOString();
  const { boxes, services, contacts, vehicles, reservations, attendances, returns } = OPEN_STUDIO_IDS;

  const attendanceSeeds: AttendanceRow[] = [
    {
      id: attendances.bmw,
      organization_id: OPEN_STUDIO_ORG_ID,
      reservation_id: reservations.bmw,
      resource_id: boxes.box1,
      contact_id: contacts.rafael,
      asset_id: vehicles.bmw,
      service_id: services.polimento,
      service_name: "Polimento Técnico + Vitrificação 9H",
      service_description: store.reservations.get(reservations.bmw)?.service_description ?? "",
      stage: "in_progress",
      arrived_at: new Date(`${today}T09:05:00-03:00`).toISOString(),
      started_at: new Date(`${today}T09:20:00-03:00`).toISOString(),
      ready_at: null,
      delivered_at: null,
      next_maintenance_on: null,
      skip_maintenance_reason: "",
      pre_existing_damage_notes: "",
      promo_consent: false,
      promo_consent_at: null,
      revision: 2,
      created_by: OPEN_STUDIO_USER_ID,
      created_at: morningIso,
      updated_at: morningIso,
    },
    {
      id: attendances.jeep,
      organization_id: OPEN_STUDIO_ORG_ID,
      reservation_id: reservations.jeep,
      resource_id: boxes.box3,
      contact_id: contacts.bruno,
      asset_id: vehicles.jeep,
      service_id: services.lavagem,
      service_name: "Lavagem Detalhada",
      service_description: store.reservations.get(reservations.jeep)?.service_description ?? "",
      stage: "ready",
      arrived_at: new Date(`${today}T10:00:00-03:00`).toISOString(),
      started_at: new Date(`${today}T10:10:00-03:00`).toISOString(),
      ready_at: new Date(`${today}T11:45:00-03:00`).toISOString(),
      delivered_at: null,
      next_maintenance_on: null,
      skip_maintenance_reason: "",
      pre_existing_damage_notes: "",
      promo_consent: false,
      promo_consent_at: null,
      revision: 3,
      created_by: OPEN_STUDIO_USER_ID,
      created_at: morningIso,
      updated_at: morningIso,
    },
  ];
  for (const att of attendanceSeeds) store.attendances.set(att.id, att);

  const returnSeeds: MaintenanceReturnRow[] = [
    {
      id: returns.rafael,
      organization_id: OPEN_STUDIO_ORG_ID,
      attendance_id: attendances.prev,
      contact_id: contacts.rafael,
      asset_id: vehicles.bmw,
      service_id: services.manutencao,
      service_name: "Manutenção de Vitrificação",
      due_on: in7Days,
      status: "pending",
      contacted_at: null,
      completed_at: null,
      generated_reservation: false,
      generated_reservation_id: null,
      notes: "Revisão periódica de hidrorepelência da vitrificação 9H.",
      revision: 1,
      created_at: yesterdayIso,
      updated_at: yesterdayIso,
    },
    {
      id: returns.mariana,
      organization_id: OPEN_STUDIO_ORG_ID,
      attendance_id: attendances.prev,
      contact_id: contacts.mariana,
      asset_id: vehicles.audi,
      service_id: services.manutencao,
      service_name: "Manutenção de Vitrificação",
      due_on: in14Days,
      status: "pending",
      contacted_at: null,
      completed_at: null,
      generated_reservation: false,
      generated_reservation_id: null,
      notes: "Retorno semestral programado na entrega anterior.",
      revision: 1,
      created_at: yesterdayIso,
      updated_at: yesterdayIso,
    },
  ];
  for (const ret of returnSeeds) store.returns.set(ret.id, ret);
}

export async function handleTodayRest(ctx: RestContext): Promise<Response | null> {
  const { request, method, pathname, searchParams, store } = ctx;

  if (pathname.startsWith(`/storage/v1/object/${PHOTO_BUCKET}/`) && (method === "POST" || method === "PUT")) {
    const storagePath = decodeStoragePath(
      pathname.slice(`/storage/v1/object/${PHOTO_BUCKET}/`.length),
    );
    if (!storagePath || !PHOTO_PATH_PATTERN.test(storagePath)) {
      return jsonResponse(400, { statusCode: "400", error: "InvalidKey", message: "Invalid storage path" });
    }
    const upsert = request.headers.get("x-upsert") === "true";
    if (method === "POST" && !upsert && store.attendancePhotoBlobs.has(storagePath)) {
      return jsonResponse(409, { statusCode: "409", error: "Duplicate", message: "The resource already exists" });
    }
    const bytes = new Uint8Array(await request.arrayBuffer());
    const mimeType = request.headers.get("content-type")?.split(";")[0]?.trim() || "application/octet-stream";
    if (!ALLOWED_PHOTO_MIMES.has(mimeType)) {
      return jsonResponse(415, { statusCode: "415", error: "InvalidMimeType", message: "Unsupported MIME type" });
    }
    if (bytes.byteLength < 1 || bytes.byteLength > 5_242_880) {
      return jsonResponse(413, { statusCode: "413", error: "EntityTooLarge", message: "File exceeds limit" });
    }
    store.attendancePhotoBlobs.set(storagePath, { bytes, mimeType });
    return jsonResponse(200, { Id: randomUUID(), Key: `${PHOTO_BUCKET}/${storagePath}` });
  }

  if (pathname === `/storage/v1/object/${PHOTO_BUCKET}` && method === "DELETE") {
    const body = await readBody(request);
    const prefixes = Array.isArray(body.prefixes) ? body.prefixes : [];
    const deleted: Array<{ name: string }> = [];
    for (const entry of prefixes) {
      const target = typeof entry === "string" ? entry : typeof (entry as { path?: unknown })?.path === "string" ? String((entry as { path: string }).path) : null;
      if (target && store.attendancePhotoBlobs.delete(target)) {
        deleted.push({ name: target });
      }
    }
    return jsonResponse(200, deleted);
  }

  if (pathname.startsWith(`/storage/v1/object/${PHOTO_BUCKET}/`) && method === "DELETE") {
    const storagePath = decodeStoragePath(
      pathname.slice(`/storage/v1/object/${PHOTO_BUCKET}/`.length),
    );
    if (!storagePath) return jsonResponse(400, { statusCode: "400", error: "InvalidKey", message: "Invalid storage path" });
    store.attendancePhotoBlobs.delete(storagePath);
    return jsonResponse(200, { message: "Successfully deleted" });
  }

  if (pathname === `/storage/v1/object/sign/${PHOTO_BUCKET}` && method === "POST") {
    const body = await readBody(request);
    const expiresIn = Number(body.expiresIn ?? 300);
    const paths = Array.isArray(body.paths) ? body.paths : [];
    const results = paths.map(rawPath => {
      const storagePath = typeof rawPath === "string" ? rawPath : "";
      if (!storagePath || !store.attendancePhotoBlobs.has(storagePath)) {
        return { error: "Object not found", path: storagePath, signedURL: null };
      }
      const { signedURL } = createSignedStorageToken(store, storagePath, expiresIn);
      return { error: null, path: storagePath, signedURL };
    });
    return jsonResponse(200, results);
  }

  if (pathname.startsWith(`/storage/v1/object/sign/${PHOTO_BUCKET}/`) && method === "POST") {
    const storagePath = decodeStoragePath(
      pathname.slice(`/storage/v1/object/sign/${PHOTO_BUCKET}/`.length),
    );
    if (!storagePath || !store.attendancePhotoBlobs.has(storagePath)) {
      return jsonResponse(404, { statusCode: "404", error: "not_found", message: "Object not found" });
    }
    const body = await readBody(request);
    const expiresIn = Number(body.expiresIn ?? 300);
    const { signedURL } = createSignedStorageToken(store, storagePath, expiresIn);
    return jsonResponse(200, { signedURL });
  }

  if (pathname.startsWith(`/storage/v1/object/sign/${PHOTO_BUCKET}/`) && method === "GET") {
    const storagePath = decodeStoragePath(
      pathname.slice(`/storage/v1/object/sign/${PHOTO_BUCKET}/`.length),
    );
    const token = searchParams.get("token") ?? "";
    const entry = token ? store.signedPhotoTokens.get(token) : undefined;
    if (!entry || entry.storagePath !== storagePath || entry.expiresAt <= Date.now()) {
      return jsonResponse(403, { statusCode: "403", error: "Forbidden", message: "Invalid or expired token" });
    }
    const blob = storagePath ? store.attendancePhotoBlobs.get(storagePath) : undefined;
    if (!blob) {
      return jsonResponse(404, { statusCode: "404", error: "not_found", message: "Object not found" });
    }
    return new Response(new Uint8Array(blob.bytes), {
      status: 200,
      headers: {
        "Content-Type": blob.mimeType,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  if (method !== "GET" && method !== "HEAD") return null;

  if (pathname === "/rest/v1/organization_service_attendances") {
    const orgFilter = searchParams.get("organization_id");
    const idFilter = searchParams.get("id");
    const resFilter = searchParams.get("reservation_id");
    const stageFilter = searchParams.get("stage");
    const rows = [...store.attendances.values()]
      .filter(item =>
        matchesFilter(orgFilter, item.organization_id) &&
        matchesFilter(idFilter, item.id) &&
        matchesFilter(resFilter, item.reservation_id) &&
        matchesFilter(stageFilter, item.stage),
      )
      .sort((a, b) => a.arrived_at.localeCompare(b.arrived_at) || a.id.localeCompare(b.id));
    return postgrestRows(request, method, searchParams, rows);
  }

  if (pathname === "/rest/v1/organization_service_attendance_photos") {
    const orgFilter = searchParams.get("organization_id");
    const attFilter = searchParams.get("attendance_id");
    const idFilter = searchParams.get("id");
    const phaseFilter = searchParams.get("phase");
    const rows = [...store.attendancePhotos.values()]
      .filter(item =>
        matchesFilter(orgFilter, item.organization_id) &&
        matchesFilter(attFilter, item.attendance_id) &&
        matchesFilter(idFilter, item.id) &&
        matchesFilter(phaseFilter, item.phase),
      )
      .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
    return postgrestRows(request, method, searchParams, rows);
  }

  if (pathname === "/rest/v1/organization_maintenance_returns") {
    const orgFilter = searchParams.get("organization_id");
    const idFilter = searchParams.get("id");
    const attFilter = searchParams.get("attendance_id");
    const statusFilter = searchParams.get("status");
    const rows = [...store.returns.values()]
      .filter(item =>
        matchesFilter(orgFilter, item.organization_id) &&
        matchesFilter(idFilter, item.id) &&
        matchesFilter(attFilter, item.attendance_id) &&
        matchesFilter(statusFilter, item.status),
      )
      .sort((a, b) => a.due_on.localeCompare(b.due_on) || a.id.localeCompare(b.id));
    return postgrestRows(request, method, searchParams, rows);
  }

  return null;
}

export function handleTodayRpc(rpcName: string, body: AnyRow, store: OpenStudioStore): Response | null {
  switch (rpcName) {
    case "start_service_attendance": {
      const resId = String(body.reservation ?? "");
      const res = store.reservations.get(resId);
      if (!res) return jsonResponse(404, { code: "P0002" });
      const existing = [...store.attendances.values()].find(item => item.reservation_id === resId);
      if (existing) return jsonResponse(200, existing.id);
      if (res.kind !== "reservation" || !res.contact_id || !res.asset_id || !res.service_id) {
        return jsonResponse(400, { code: "23514" });
      }
      if (res.status !== "confirmed") return jsonResponse(409, { code: "P0409" });
      const service = store.services.get(res.service_id);
      if (!service) return jsonResponse(404, { code: "P0002" });
      const id = randomUUID();
      const stamp = new Date().toISOString();
      store.attendances.set(id, {
        id,
        organization_id: OPEN_STUDIO_ORG_ID,
        reservation_id: res.id,
        resource_id: res.resource_id,
        contact_id: res.contact_id,
        asset_id: res.asset_id,
        service_id: res.service_id,
        service_name: service.name,
        service_description: res.service_description,
        stage: "arrived",
        arrived_at: stamp,
        started_at: null,
        ready_at: null,
        delivered_at: null,
        next_maintenance_on: null,
        skip_maintenance_reason: "",
        pre_existing_damage_notes: "",
        promo_consent: false,
        promo_consent_at: null,
        revision: 1,
        created_by: OPEN_STUDIO_USER_ID,
        created_at: stamp,
        updated_at: stamp,
      });
      return jsonResponse(200, id);
    }

    case "advance_service_attendance": {
      const attId = String(body.attendance ?? "");
      const expectedRev = Number(body.expected_revision ?? 0);
      const nextStage = String(body.next_stage ?? "") as AttendanceRow["stage"];
      const current = store.attendances.get(attId);
      if (!current) return jsonResponse(404, { code: "P0002" });
      if (current.revision !== expectedRev) return jsonResponse(409, { code: "40001" });
      const validNext =
        (current.stage === "arrived" && nextStage === "in_progress") ||
        (current.stage === "in_progress" && nextStage === "ready") ||
        (current.stage === "ready" && nextStage === "delivered");
      if (!validNext) return jsonResponse(409, { code: "P0409" });
      const stamp = new Date().toISOString();
      const nextRevision = current.revision + 1;
      let maintenanceReturnId: string | null = null;

      if (nextStage === "in_progress") {
        store.attendances.set(current.id, { ...current, stage: "in_progress", started_at: stamp, revision: nextRevision, updated_at: stamp });
      } else if (nextStage === "ready") {
        store.attendances.set(current.id, { ...current, stage: "ready", ready_at: stamp, revision: nextRevision, updated_at: stamp });
      } else {
        const nextMaint = typeof body.next_maintenance_on === "string" && body.next_maintenance_on ? body.next_maintenance_on : null;
        const skipTrimmed = String(body.skip_reason ?? "").trim();
        if (!nextMaint && !skipTrimmed) return jsonResponse(422, { code: "P0422" });
        store.attendances.set(current.id, {
          ...current,
          stage: "delivered",
          delivered_at: stamp,
          next_maintenance_on: nextMaint,
          skip_maintenance_reason: nextMaint ? "" : skipTrimmed,
          revision: nextRevision,
          updated_at: stamp,
        });
        const res = store.reservations.get(current.reservation_id);
        if (res && res.status !== "completed") {
          store.reservations.set(res.id, { ...res, status: "completed", revision: res.revision + 1, updated_at: stamp });
        }
        const asset = store.assets.get(current.asset_id);
        if (asset) {
          store.assets.set(asset.id, {
            ...asset,
            last_service_name: current.service_name,
            last_service_at: stamp,
            next_maintenance_on: nextMaint,
          });
        }
        if (nextMaint) {
          maintenanceReturnId = randomUUID();
          store.returns.set(maintenanceReturnId, {
            id: maintenanceReturnId,
            organization_id: OPEN_STUDIO_ORG_ID,
            attendance_id: current.id,
            contact_id: current.contact_id,
            asset_id: current.asset_id,
            service_id: current.service_id,
            service_name: current.service_name,
            due_on: nextMaint,
            status: "pending",
            contacted_at: null,
            completed_at: null,
            generated_reservation: false,
            generated_reservation_id: null,
            notes: "",
            revision: 1,
            created_at: stamp,
            updated_at: stamp,
          });
        }
      }
      return jsonResponse(200, {
        id: current.id,
        stage: nextStage,
        revision: nextRevision,
        maintenance_return_id: maintenanceReturnId,
      });
    }

    case "update_maintenance_return": {
      const retId = String(body.return_id ?? "");
      const expectedRev = Number(body.expected_revision ?? 0);
      const action = String(body.action ?? "");
      const current = store.returns.get(retId);
      if (!current) return jsonResponse(404, { code: "P0002" });
      if (current.revision !== expectedRev) return jsonResponse(409, { code: "40001" });
      if (current.status === "completed") return jsonResponse(409, { code: "P0409" });
      const stamp = new Date().toISOString();
      const nextRevision = current.revision + 1;
      const nextNotes = body.notes == null ? current.notes : String(body.notes).trim();

      if (action === "mark_contacted") {
        store.returns.set(current.id, {
          ...current,
          status: "contacted",
          contacted_at: current.contacted_at ?? stamp,
          notes: nextNotes,
          revision: nextRevision,
          updated_at: stamp,
        });
        return jsonResponse(200, { id: current.id, status: "contacted", revision: nextRevision, generated_reservation: false });
      }

      const genRes = Boolean(body.generated_reservation);
      const genResId = typeof body.generated_reservation_id === "string" && body.generated_reservation_id ? body.generated_reservation_id : null;
      store.returns.set(current.id, {
        ...current,
        status: "completed",
        contacted_at: current.contacted_at ?? stamp,
        completed_at: stamp,
        generated_reservation: genRes,
        generated_reservation_id: genResId,
        notes: nextNotes,
        revision: nextRevision,
        updated_at: stamp,
      });
      return jsonResponse(200, { id: current.id, status: "completed", revision: nextRevision, generated_reservation: genRes });
    }

    case "update_attendance_checklist": {
      const org = String(body.org ?? "");
      const attId = String(body.attendance ?? "");
      const expectedRev = Number(body.expected_revision ?? 0);
      const hasNotes = body.damage_notes !== null && body.damage_notes !== undefined;
      const hasConsent = body.consent !== null && body.consent !== undefined;
      if (!attId || !Number.isInteger(expectedRev) || expectedRev < 1 || (!hasNotes && !hasConsent)) {
        return jsonResponse(400, { code: "23514" });
      }
      const current = store.attendances.get(attId);
      if (!current || current.organization_id !== org) return jsonResponse(404, { code: "P0002" });
      if (current.revision !== expectedRev) return jsonResponse(409, { code: "40001" });
      const nextNotes = hasNotes ? String(body.damage_notes).trim() : current.pre_existing_damage_notes;
      if (nextNotes.length > 1200) return jsonResponse(400, { code: "23514" });
      const stamp = new Date().toISOString();
      const nextConsent = hasConsent ? Boolean(body.consent) : current.promo_consent;
      const nextConsentAt = !hasConsent
        ? current.promo_consent_at
        : nextConsent
          ? (current.promo_consent_at ?? stamp)
          : null;
      const nextRevision = current.revision + 1;
      store.attendances.set(current.id, {
        ...current,
        pre_existing_damage_notes: nextNotes,
        promo_consent: nextConsent,
        promo_consent_at: nextConsentAt,
        revision: nextRevision,
        updated_at: stamp,
      });
      return jsonResponse(200, {
        id: current.id,
        revision: nextRevision,
        pre_existing_damage_notes: nextNotes,
        promo_consent: nextConsent,
        promo_consent_at: nextConsentAt,
      });
    }

    case "add_service_attendance_photo": {
      const org = String(body.org ?? "");
      const attId = String(body.attendance ?? "");
      const phase = String(body.phase ?? "") as AttendancePhotoRow["phase"];
      const storagePath = String(body.storage_path ?? "");
      const fileName = String(body.file_name ?? "").trim();
      const mimeType = String(body.mime_type ?? "") as AttendancePhotoRow["mime_type"];
      const sizeBytes = Number(body.size_bytes ?? 0);

      if (
        !attId ||
        !["entrada", "entrega"].includes(phase) ||
        !ALLOWED_PHOTO_MIMES.has(mimeType) ||
        !Number.isInteger(sizeBytes) ||
        sizeBytes < 1 ||
        sizeBytes > 5_242_880 ||
        !fileName ||
        fileName.length > 180 ||
        !storagePath.startsWith(`${org}/${attId}/${phase}/`) ||
        !PHOTO_PATH_PATTERN.test(storagePath)
      ) {
        return jsonResponse(400, { code: "23514" });
      }
      const current = store.attendances.get(attId);
      if (!current || current.organization_id !== org) return jsonResponse(404, { code: "P0002" });
      const existingCount = [...store.attendancePhotos.values()].filter(
        item => item.organization_id === org && item.attendance_id === attId && item.phase === phase,
      ).length;
      if (existingCount >= 6) return jsonResponse(422, { code: "P0422" });

      const id = randomUUID();
      const stamp = new Date().toISOString();
      store.attendancePhotos.set(id, {
        id,
        organization_id: org,
        attendance_id: attId,
        phase,
        storage_path: storagePath,
        file_name: fileName,
        mime_type: mimeType,
        size_bytes: sizeBytes,
        created_by: OPEN_STUDIO_USER_ID,
        created_at: stamp,
      });
      return jsonResponse(200, id);
    }

    case "delete_service_attendance_photo": {
      const org = String(body.org ?? "");
      const attId = String(body.attendance ?? "");
      const photoId = String(body.photo_id ?? "");
      if (!attId || !photoId) return jsonResponse(400, { code: "23514" });
      const current = store.attendances.get(attId);
      if (!current || current.organization_id !== org) return jsonResponse(404, { code: "P0002" });
      const photo = store.attendancePhotos.get(photoId);
      if (!photo || photo.organization_id !== org || photo.attendance_id !== attId) {
        return jsonResponse(404, { code: "P0002" });
      }
      store.attendancePhotos.delete(photoId);
      for (const [token, entry] of store.signedPhotoTokens.entries()) {
        if (entry.photoId === photoId) store.signedPhotoTokens.delete(token);
      }
      return jsonResponse(200, photo.storage_path);
    }

    default:
      return null;
  }
}
