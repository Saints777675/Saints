import { randomUUID } from "node:crypto";
import { searchAutomotiveRecords } from "@/features/workspace/studio-search";
import {
  type AnyRow,
  type AssetRow,
  type ContactRow,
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

export function seedContacts(store: OpenStudioStore): void {
  const today = saoPauloTodayYmd();
  const in7Days = addDaysYmd(today, 7);
  const in14Days = addDaysYmd(today, 14);
  const twoDaysAgo = new Date(Date.now() - 2 * 86_400_000).toISOString();
  const yesterdayIso = new Date(Date.now() - 86_400_000).toISOString();
  const { contacts, vehicles } = OPEN_STUDIO_IDS;

  const contactSeeds: ContactRow[] = [
    { id: contacts.rafael, organization_id: OPEN_STUDIO_ORG_ID, name: "Rafael Mendes", email: "rafael.mendes@exemplo.com", phone: "27997995181", company_id: null, customer_at: twoDaysAgo, archived_at: null, favorite: true, notes: "Prefere contato por WhatsApp pela manhã." },
    { id: contacts.camila, organization_id: OPEN_STUDIO_ORG_ID, name: "Camila Rocha", email: "camila.rocha@exemplo.com", phone: "27998123456", company_id: null, customer_at: twoDaysAgo, archived_at: null, favorite: true, notes: "Veículo com PPF frontal programado para 2 dias." },
    { id: contacts.bruno, organization_id: OPEN_STUDIO_ORG_ID, name: "Bruno Almeida", email: "bruno.almeida@exemplo.com", phone: "27999441122", company_id: null, customer_at: yesterdayIso, archived_at: null, favorite: false, notes: "" },
    { id: contacts.mariana, organization_id: OPEN_STUDIO_ORG_ID, name: "Mariana Costa", email: "mariana.costa@exemplo.com", phone: "27999778899", company_id: null, customer_at: yesterdayIso, archived_at: null, favorite: false, notes: "" },
  ];
  for (const contact of contactSeeds) store.contacts.set(contact.id, contact);

  const assetSeeds: AssetRow[] = [
    { id: vehicles.bmw, organization_id: OPEN_STUDIO_ORG_ID, contact_id: contacts.rafael, kind: "vehicle", identifier: "ABC4D21", brand: "BMW", model: "320i", color: "Preto Safira", year: 2023, notes: "Verniz sensível, usar boina de refino macia.", last_service_name: "Lavagem Detalhada", last_service_at: twoDaysAgo, next_maintenance_on: in7Days },
    { id: vehicles.porsche, organization_id: OPEN_STUDIO_ORG_ID, contact_id: contacts.camila, kind: "vehicle", identifier: "XYZ9K88", brand: "Porsche", model: "Macan", color: "Cinza Giz", year: 2024, notes: "Capô, para-choque, para-lamas e retrovisores.", last_service_name: null, last_service_at: null, next_maintenance_on: null },
    { id: vehicles.jeep, organization_id: OPEN_STUDIO_ORG_ID, contact_id: contacts.bruno, kind: "vehicle", identifier: "MNO7P33", brand: "Jeep", model: "Compass", color: "Branco Polar", year: 2022, notes: "Bancos em couro claro.", last_service_name: "Lavagem Detalhada", last_service_at: yesterdayIso, next_maintenance_on: null },
    { id: vehicles.audi, organization_id: OPEN_STUDIO_ORG_ID, contact_id: contacts.mariana, kind: "vehicle", identifier: "JKL2M10", brand: "Audi", model: "Q3", color: "Prata Florete", year: 2023, notes: "", last_service_name: "Polimento Técnico + Vitrificação 9H", last_service_at: twoDaysAgo, next_maintenance_on: in14Days },
  ];
  for (const asset of assetSeeds) store.assets.set(asset.id, asset);
}

export async function handleContactsRest(ctx: RestContext): Promise<Response | null> {
  const { request, method, pathname, searchParams, store } = ctx;

  if (pathname === "/rest/v1/commercial_contacts") {
    const orgFilter = searchParams.get("organization_id");
    const idFilter = searchParams.get("id");
    const archivedFilter = searchParams.get("archived_at");
    const favoriteFilter = searchParams.get("favorite");
    const customerFilter = searchParams.get("customer_at");
    const nameFilter = searchParams.get("name");
    if (method === "GET" || method === "HEAD") {
      const rows = [...store.contacts.values()]
        .filter(row =>
          matchesFilter(orgFilter, row.organization_id) &&
          matchesFilter(idFilter, row.id) &&
          matchesFilter(archivedFilter, row.archived_at) &&
          matchesFilter(favoriteFilter, row.favorite) &&
          matchesFilter(customerFilter, row.customer_at) &&
          matchesFilter(nameFilter, row.name),
        )
        .sort((a, b) => a.name.localeCompare(b.name));
      return postgrestRows(request, method, searchParams, rows);
    }
    if (method === "PATCH") {
      const id = idFilter?.slice(3) ?? "";
      const prev = store.contacts.get(id);
      if (!prev) return postgrestRows(request, method, searchParams, []);
      const changes = await readBody(request);
      const updated = { ...prev, ...changes, id, organization_id: OPEN_STUDIO_ORG_ID } as ContactRow;
      store.contacts.set(id, updated);
      return postgrestRows(request, method, searchParams, [{ id }]);
    }
    return null;
  }

  if (pathname === "/rest/v1/customer_assets") {
    if (method === "GET" || method === "HEAD") {
      const orgFilter = searchParams.get("organization_id");
      const contactFilter = searchParams.get("contact_id");
      const idFilter = searchParams.get("id");
      const rows = [...store.assets.values()]
        .filter(row =>
          matchesFilter(orgFilter, row.organization_id) &&
          matchesFilter(contactFilter, row.contact_id) &&
          matchesFilter(idFilter, row.id),
        )
        .sort((a, b) => a.identifier.localeCompare(b.identifier));
      return postgrestRows(request, method, searchParams, rows);
    }
    if (method === "POST") {
      const body = await readBody(request);
      const identifier = String(body.identifier ?? "").toUpperCase().replace(/[\s-]/g, "");
      if ([...store.assets.values()].some(row => row.identifier === identifier)) {
        return jsonResponse(409, { code: "23505" });
      }
      const id = randomUUID();
      const created: AssetRow = {
        id,
        organization_id: OPEN_STUDIO_ORG_ID,
        contact_id: String(body.contact_id ?? ""),
        kind: "vehicle",
        identifier,
        brand: String(body.brand ?? ""),
        model: String(body.model ?? ""),
        color: String(body.color ?? ""),
        year: typeof body.year === "number" ? body.year : null,
        notes: String(body.notes ?? ""),
        last_service_name: null,
        last_service_at: null,
        next_maintenance_on: null,
      };
      store.assets.set(id, created);
      return postgrestRows(request, method, searchParams, [{ id }], 201);
    }
    return null;
  }

  if (pathname === "/rest/v1/commercial_activities" && method === "GET") {
    const contactFilter = searchParams.get("contact_id");
    const rows = [...store.activities.values()].filter(row => matchesFilter(contactFilter, row.contact_id));
    return postgrestRows(request, method, searchParams, rows);
  }

  return null;
}

export function handleContactsRpc(rpcName: string, body: AnyRow, store: OpenStudioStore): Response | null {
  switch (rpcName) {
    case "create_commercial_contact": {
      const id = randomUUID();
      store.contacts.set(id, {
        id,
        organization_id: OPEN_STUDIO_ORG_ID,
        name: String(body.person_name ?? ""),
        email: String(body.address ?? ""),
        phone: String(body.telephone ?? ""),
        company_id: null,
        customer_at: body.as_customer ? new Date().toISOString() : null,
        archived_at: null,
        favorite: false,
        notes: "",
      });
      return jsonResponse(200, id);
    }

    case "record_commercial_activity": {
      const id = randomUUID();
      store.activities.set(id, {
        id,
        organization_id: OPEN_STUDIO_ORG_ID,
        kind: String(body.action ?? "note"),
        detail: String(body.note ?? ""),
        created_at: new Date().toISOString(),
        actor_id: OPEN_STUDIO_USER_ID,
        lead_id: null,
        contact_id: body.resource_kind === "contact" ? String(body.resource ?? "") : null,
        opportunity_id: null,
      });
      return jsonResponse(200, id);
    }

    case "search_vehicle_contacts": {
      if (body.org !== OPEN_STUDIO_ORG_ID) return jsonResponse(200, []);
      const term = String(body.term ?? "");
      const includeArchived = Boolean(body.include_archived);
      const onlyFavorites = Boolean(body.only_favorites);
      const onlyCustomers = Boolean(body.only_customers);
      const offset = Number(body.page_offset ?? 0);
      const limit = Number(body.row_limit ?? 25);
      const plate = term.toUpperCase().replace(/[\s-]/g, "");
      const digits = (phone: string) => phone.replace(/[^0-9]/g, "").replace(/^55(?=\d{10,11}$)/, "");
      const rows = [...store.contacts.values()].filter(contact => {
        if (contact.organization_id !== OPEN_STUDIO_ORG_ID) return false;
        if (Boolean(contact.archived_at) !== includeArchived) return false;
        if (onlyFavorites && !contact.favorite) return false;
        if (onlyCustomers && !contact.customer_at) return false;
        const byName = contact.name.toLowerCase().includes(term.toLowerCase());
        const byPhone = /^[+0-9().\s-]+$/.test(term) && Boolean(digits(term)) && digits(contact.phone) === digits(term);
        const byPlate = Boolean(plate) && [...store.assets.values()].some(asset => asset.organization_id === OPEN_STUDIO_ORG_ID && asset.contact_id === contact.id && asset.identifier.includes(plate));
        return byName || byPhone || byPlate;
      });
      return jsonResponse(200, rows.slice(offset, offset + limit));
    }

    case "workspace_search": {
      if (body.org !== OPEN_STUDIO_ORG_ID) return jsonResponse(200, []);
      const term = String(body.term ?? "");
      const kind = String(body.search_kind ?? "all");
      const pageOffset = Number(body.page_offset ?? 0);
      const page = Number.isFinite(pageOffset) && pageOffset >= 0 ? Math.floor(pageOffset / 12) : 0;
      const validKind = kind === "customer" || kind === "vehicle" || kind === "quote" ? kind : "all";
      const contacts = [...store.contacts.values()].filter(contact => contact.organization_id === OPEN_STUDIO_ORG_ID && !contact.archived_at);
      const vehicles = [...store.assets.values()].filter(asset => asset.organization_id === OPEN_STUDIO_ORG_ID);
      const quotes = [...store.quotes.values()]
        .filter(quote => quote.organization_id === OPEN_STUDIO_ORG_ID)
        .map(quote => ({
          id: quote.id,
          title: quote.title,
          contact_id: quote.contact_id,
          client_name: quote.snapshot.client_name,
          vehicle: quote.quote_details.vehicle,
        }));
      const result = searchAutomotiveRecords({ term, kind: validKind, page, contacts, vehicles, quotes });
      const nextItem = result.hasMore
        ? searchAutomotiveRecords({ term, kind: validKind, page: page + 1, contacts, vehicles, quotes }).items[0]
        : undefined;
      return jsonResponse(200, nextItem ? [...result.items, nextItem] : result.items);
    }

    default:
      return null;
  }
}
