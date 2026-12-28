import { randomBytes, randomUUID } from "node:crypto";
import {
  type AnyRow,
  type BoxRow,
  OPEN_STUDIO_DISPLAY_NAME,
  OPEN_STUDIO_EMAIL,
  OPEN_STUDIO_IDS,
  OPEN_STUDIO_NAME,
  OPEN_STUDIO_ORG_ID,
  OPEN_STUDIO_USER_ID,
  type OpenStudioStore,
  type RestContext,
  type ServiceRow,
  jsonResponse,
  matchesFilter,
  postgrestRows,
  readBody,
} from "./store";

export function seedCatalog(store: OpenStudioStore): void {
  const { boxes, services } = OPEN_STUDIO_IDS;

  store.workspace = {
    owner_id: OPEN_STUDIO_USER_ID,
    name: OPEN_STUDIO_NAME,
    display_name: OPEN_STUDIO_DISPLAY_NAME,
    segment: "estetica_automotiva",
    objective: "Operar orçamentos, agenda por box e rotina diária do estúdio",
  };

  store.businessProfile = {
    organization_id: OPEN_STUDIO_ORG_ID,
    business_name: OPEN_STUDIO_NAME,
    services: "Polimento técnico, vitrificação cerâmica 9H, PPF e lavagem detalhada",
    hours: "Seg a Sáb · 08:00 às 18:00",
    location: "Av. Central, 1240 · Laranjeiras, Serra - ES",
    whatsapp_number: "27997995181",
    whatsapp_message: "Olá! Quero agendar um serviço no Studio Prime Detailing.",
    google_review_url: "",
    pix_key: "",
    capture_revision: 1,
  };

  const boxSeeds: BoxRow[] = [
    { id: boxes.box1, organization_id: OPEN_STUDIO_ORG_ID, name: "Box 1 · Polimento", description: "Correção de pintura e vitrificação cerâmica", display_order: 1, active: true, revision: 1 },
    { id: boxes.box2, organization_id: OPEN_STUDIO_ORG_ID, name: "Box 2 · PPF", description: "Aplicação de película protetora de pintura", display_order: 2, active: true, revision: 1 },
    { id: boxes.box3, organization_id: OPEN_STUDIO_ORG_ID, name: "Box 3 · Lavagem", description: "Lavagem detalhada e higienização interna", display_order: 3, active: true, revision: 1 },
  ];
  for (const box of boxSeeds) store.boxes.set(box.id, box);

  const serviceSeeds: ServiceRow[] = [
    {
      id: services.polimento,
      organization_id: OPEN_STUDIO_ORG_ID,
      name: "Polimento Técnico + Vitrificação 9H",
      duration_value: 4,
      duration_unit: "hours",
      base_price_cents: 185000,
      is_package: true,
      package_items: "Lavagem descontaminante + Polimento técnico + Vitrificação cerâmica 9H",
      price_hatch_cents: 165000,
      price_sedan_cents: 185000,
      price_suv_cents: 215000,
      price_picape_cents: 245000,
      active: true,
      revision: 1,
    },
    {
      id: services.ppf,
      organization_id: OPEN_STUDIO_ORG_ID,
      name: "PPF Frontal Completo",
      duration_value: 2,
      duration_unit: "days",
      base_price_cents: 540000,
      is_package: false,
      package_items: "",
      price_hatch_cents: 490000,
      price_sedan_cents: 540000,
      price_suv_cents: 590000,
      price_picape_cents: 640000,
      active: true,
      revision: 1,
    },
    {
      id: services.lavagem,
      organization_id: OPEN_STUDIO_ORG_ID,
      name: "Lavagem Detalhada",
      duration_value: 2,
      duration_unit: "hours",
      base_price_cents: 28000,
      is_package: false,
      package_items: "",
      price_hatch_cents: 24000,
      price_sedan_cents: 28000,
      price_suv_cents: 34000,
      price_picape_cents: 39000,
      active: true,
      revision: 1,
    },
    {
      id: services.higienizacao,
      organization_id: OPEN_STUDIO_ORG_ID,
      name: "Higienização Interna + Selante",
      duration_value: 2,
      duration_unit: "hours",
      base_price_cents: 45000,
      is_package: false,
      package_items: "",
      price_hatch_cents: null,
      price_sedan_cents: null,
      price_suv_cents: null,
      price_picape_cents: null,
      active: true,
      revision: 1,
    },
    {
      id: services.manutencao,
      organization_id: OPEN_STUDIO_ORG_ID,
      name: "Manutenção de Vitrificação",
      duration_value: 3,
      duration_unit: "hours",
      base_price_cents: 62000,
      is_package: false,
      package_items: "",
      price_hatch_cents: null,
      price_sedan_cents: null,
      price_suv_cents: null,
      price_picape_cents: null,
      active: true,
      revision: 1,
    },
  ];
  for (const service of serviceSeeds) store.services.set(service.id, service);
}

const isValidCents = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 999_999_999;

const isValidOptionalCents = (value: unknown): value is number | null =>
  value === null || isValidCents(value);

const sizePriceFields = [
  "price_hatch_cents",
  "price_sedan_cents",
  "price_suv_cents",
  "price_picape_cents",
] as const;

function validateServicePatch(body: AnyRow): boolean {
  if (body.base_price_cents !== undefined && !isValidCents(body.base_price_cents)) return false;
  if (body.is_package !== undefined && typeof body.is_package !== "boolean") return false;
  if (body.package_items !== undefined && (typeof body.package_items !== "string" || body.package_items.length > 400)) {
    return false;
  }
  for (const field of sizePriceFields) {
    if (body[field] !== undefined && !isValidOptionalCents(body[field])) return false;
  }
  return true;
}

export async function handleCatalogRest(ctx: RestContext): Promise<Response | null> {
  const { request, method, pathname, searchParams, store } = ctx;

  if (pathname === "/rest/v1/personal_workspaces") {
    if (method === "GET") return postgrestRows(request, method, searchParams, [store.workspace]);
    if (method === "PATCH") {
      const changes = await readBody(request);
      store.workspace = { ...store.workspace, ...changes, owner_id: OPEN_STUDIO_USER_ID };
      return postgrestRows(request, method, searchParams, [{ owner_id: OPEN_STUDIO_USER_ID }]);
    }
    if (method === "POST") return jsonResponse(201, [store.workspace]);
    return null;
  }

  if (pathname === "/rest/v1/organization_members" && method === "GET") {
    const orgFilter = searchParams.get("organization_id");
    const row = {
      organization_id: OPEN_STUDIO_ORG_ID,
      role: "owner",
      organizations: {
        name: store.businessProfile.business_name || store.workspace.name,
        time_zone: "America/Sao_Paulo",
        plan: "pro",
        segment: "estetica_automotiva",
      },
    };
    const rows = matchesFilter(orgFilter, OPEN_STUDIO_ORG_ID) ? [row] : [];
    return postgrestRows(request, method, searchParams, rows);
  }

  if (pathname === "/rest/v1/organizations" && method === "GET") {
    const idFilter = searchParams.get("id");
    const row = {
      id: OPEN_STUDIO_ORG_ID,
      name: store.businessProfile.business_name || store.workspace.name,
      time_zone: "America/Sao_Paulo",
      plan: "pro",
      segment: "estetica_automotiva",
    };
    return postgrestRows(request, method, searchParams, matchesFilter(idFilter, OPEN_STUDIO_ORG_ID) ? [row] : []);
  }

  if (pathname === "/rest/v1/organization_business_profiles") {
    const orgFilter = searchParams.get("organization_id");
    const matchesOrg = !orgFilter || matchesFilter(orgFilter, OPEN_STUDIO_ORG_ID);
    if (method === "GET") {
      return postgrestRows(request, method, searchParams, matchesOrg ? [store.businessProfile] : []);
    }
    if (method === "PATCH" || method === "POST") {
      const body = await readBody(request);
      if (!matchesOrg && body.organization_id && body.organization_id !== OPEN_STUDIO_ORG_ID) {
        return jsonResponse(403, { code: "42501" });
      }
      if (body.pix_key !== undefined && (typeof body.pix_key !== "string" || body.pix_key.length > 77)) {
        return jsonResponse(400, { code: "23514" });
      }
      store.businessProfile = {
        ...store.businessProfile,
        ...(typeof body.business_name === "string" ? { business_name: body.business_name } : {}),
        ...(typeof body.services === "string" ? { services: body.services } : {}),
        ...(typeof body.hours === "string" ? { hours: body.hours } : {}),
        ...(typeof body.location === "string" ? { location: body.location } : {}),
        ...(typeof body.whatsapp_number === "string" ? { whatsapp_number: body.whatsapp_number } : {}),
        ...(typeof body.whatsapp_message === "string" ? { whatsapp_message: body.whatsapp_message } : {}),
        ...(typeof body.google_review_url === "string" ? { google_review_url: body.google_review_url } : {}),
        ...(typeof body.pix_key === "string" ? { pix_key: body.pix_key } : {}),
        capture_revision: store.businessProfile.capture_revision + 1,
      };
      if (store.businessProfile.business_name) {
        store.workspace.name = store.businessProfile.business_name;
      }
      return postgrestRows(request, method, searchParams, [store.businessProfile], method === "POST" ? 201 : 200);
    }
    return null;
  }

  if (pathname === "/rest/v1/organization_service_catalog" || pathname === "/rest/v1/organization_schedulable_resources") {
    const isServices = pathname.endsWith("organization_service_catalog");
    const map = isServices ? store.services : store.boxes;
    if (method === "GET") {
      const orgFilter = searchParams.get("organization_id");
      const idFilter = searchParams.get("id");
      const activeFilter = searchParams.get("active");
      const rows = [...map.values()].filter(row =>
        matchesFilter(orgFilter, row.organization_id) &&
        matchesFilter(idFilter, row.id) &&
        matchesFilter(activeFilter, row.active),
      );
      const activeFirst = searchParams.get("order")?.startsWith("active.desc");
      rows.sort((a, b) =>
        (activeFirst ? Number(b.active) - Number(a.active) : 0) ||
        (("display_order" in a ? a.display_order : 0) - ("display_order" in b ? b.display_order : 0)) ||
        a.name.localeCompare(b.name),
      );
      return postgrestRows(request, method, searchParams, rows);
    }
    if (method === "POST") {
      const body = await readBody(request);
      if (body.organization_id && body.organization_id !== OPEN_STUDIO_ORG_ID) {
        return jsonResponse(403, { code: "42501" });
      }
      const name = String(body.name ?? "").trim();
      if ([...map.values()].some(row => row.name.toLowerCase() === name.toLowerCase())) {
        return jsonResponse(409, { code: "23505" });
      }
      if (isServices && !validateServicePatch(body)) {
        return jsonResponse(400, { code: "23514" });
      }
      const id = randomUUID();
      if (isServices) {
        store.services.set(id, {
          id,
          organization_id: OPEN_STUDIO_ORG_ID,
          name,
          duration_value: Number(body.duration_value ?? 2),
          duration_unit: body.duration_unit === "days" ? "days" : "hours",
          base_price_cents: body.base_price_cents === undefined ? 0 : (body.base_price_cents as number),
          is_package: body.is_package === true,
          package_items: typeof body.package_items === "string" ? body.package_items : "",
          price_hatch_cents: body.price_hatch_cents === undefined ? null : (body.price_hatch_cents as number | null),
          price_sedan_cents: body.price_sedan_cents === undefined ? null : (body.price_sedan_cents as number | null),
          price_suv_cents: body.price_suv_cents === undefined ? null : (body.price_suv_cents as number | null),
          price_picape_cents: body.price_picape_cents === undefined ? null : (body.price_picape_cents as number | null),
          active: body.active !== false,
          revision: 1,
        });
      } else {
        store.boxes.set(id, {
          id,
          organization_id: OPEN_STUDIO_ORG_ID,
          name,
          description: String(body.description ?? ""),
          display_order: Number(body.display_order ?? store.boxes.size + 1),
          active: body.active !== false,
          revision: 1,
        });
      }
      return postgrestRows(request, method, searchParams, [{ id }], 201);
    }
    if (method === "PATCH") {
      const body = await readBody(request);
      const id = searchParams.get("id")?.slice(3) ?? "";
      const orgFilter = searchParams.get("organization_id");
      const revFilter = searchParams.get("revision");
      const prev = map.get(id);
      if (!prev || !matchesFilter(orgFilter, prev.organization_id) || (revFilter && revFilter !== `eq.${prev.revision}`)) {
        return postgrestRows(request, method, searchParams, []);
      }
      if (isServices && !validateServicePatch(body)) {
        return jsonResponse(400, { code: "23514" });
      }
      const nextName = typeof body.name === "string" ? body.name.trim() : prev.name;
      if ([...map.values()].some(row => row.id !== id && row.name.toLowerCase() === nextName.toLowerCase())) {
        return jsonResponse(409, { code: "23505" });
      }
      const updated = { ...prev, ...body, organization_id: prev.organization_id, name: nextName, id, revision: prev.revision + 1 };
      (map as Map<string, AnyRow>).set(id, updated);
      return postgrestRows(request, method, searchParams, [{ id }]);
    }
    return null;
  }

  return null;
}

export function handleCatalogRpc(rpcName: string, body: AnyRow, store: OpenStudioStore): Response | null {
  switch (rpcName) {
    case "is_saints_operator":
      return jsonResponse(200, false);

    case "commercial_members":
      return jsonResponse(200, [{ id: OPEN_STUDIO_USER_ID, email: OPEN_STUDIO_EMAIL, role: "owner" }]);

    case "read_studio_team":
      return jsonResponse(200, {
        members: [{ id: OPEN_STUDIO_USER_ID, email: OPEN_STUDIO_EMAIL, role: "owner" }],
        invitations: [...store.invitations.values()],
      });

    case "invite_studio_member": {
      const token = randomBytes(32).toString("hex");
      store.invitations.set(token, {
        id: randomUUID(),
        organization: OPEN_STUDIO_ORG_ID,
        email: String(body.p_email ?? ""),
        expires_at: new Date(Date.now() + 604_800_000).toISOString(),
      });
      return jsonResponse(200, token);
    }

    case "deactivate_studio_member":
      return jsonResponse(200, false);

    default:
      return null;
  }
}
