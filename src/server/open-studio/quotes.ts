import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { StudioQuoteInput } from "@/features/commercial/studio-quote-contract";
import {
  type AnyRow,
  OPEN_STUDIO_IDS,
  OPEN_STUDIO_NAME,
  OPEN_STUDIO_ORG_ID,
  type OpenStudioStore,
  type QuoteDocRow,
  type RestContext,
  addDaysYmd,
  jsonResponse,
  matchesFilter,
  postgrestRows,
  saoPauloTodayYmd,
} from "./store";

export function quoteHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function quoteStatus(quote: QuoteDocRow) {
  return quote.quote_decision ?? (Date.parse(quote.quote_expires_at) <= Date.now() ? "expired" : quote.quote_sent_at ? "sent" : "draft");
}

const receiptReservationStatuses = new Set(["pending_confirmation", "confirmed", "completed"]);
const receiptReservationOrder: Record<string, number> = {
  confirmed: 0,
  pending_confirmation: 1,
  completed: 2,
};

function approvedQuoteReceipt(store: OpenStudioStore, org: string, quoteId: string) {
  const pixKey = (store.businessProfile.pix_key ?? "").trim();
  const reservations = [...store.reservations.values()]
    .filter(
      item =>
        item.organization_id === org &&
        item.quote_document_id === quoteId &&
        item.kind === "reservation" &&
        receiptReservationStatuses.has(item.status),
    )
    .sort((a, b) => {
      const rankDiff = (receiptReservationOrder[a.status] ?? 9) - (receiptReservationOrder[b.status] ?? 9);
      if (rankDiff !== 0) return rankDiff;
      const startDiff = Date.parse(b.starts_at) - Date.parse(a.starts_at);
      if (startDiff !== 0) return startDiff;
      return b.created_at.localeCompare(a.created_at);
    });

  const latest = reservations[0];
  const boxName = latest ? store.boxes.get(latest.resource_id)?.name : undefined;

  return {
    ...(pixKey ? { pix_key: pixKey } : {}),
    ...(latest && boxName
      ? {
          reservation: {
            box_name: boxName,
            starts_at: latest.starts_at,
            ends_at: latest.ends_at,
            status: latest.status as "pending_confirmation" | "confirmed" | "completed",
            time_zone: "America/Sao_Paulo",
          },
        }
      : {}),
  };
}

export function seedQuotes(store: OpenStudioStore): void {
  const today = saoPauloTodayYmd();
  const in14Days = addDaysYmd(today, 14);
  const in30Days = addDaysYmd(today, 30);
  const twoDaysAgo = new Date(Date.now() - 2 * 86_400_000).toISOString();
  const fourDaysAgo = new Date(Date.now() - 4 * 86_400_000).toISOString();
  const yesterdayIso = new Date(Date.now() - 86_400_000).toISOString();
  const morningIso = new Date(`${today}T08:30:00-03:00`).toISOString();
  const { contacts, vehicles, services, quotes } = OPEN_STUDIO_IDS;

  const quoteSeeds: QuoteDocRow[] = [
    {
      id: quotes.rafael,
      organization_id: OPEN_STUDIO_ORG_ID,
      kind: "quote",
      title: "Polimento Técnico + Vitrificação 9H · BMW 320i",
      contact_id: contacts.rafael,
      created_at: twoDaysAgo,
      current_version: 1,
      version: 1,
      approved_version: 1,
      quote_asset_id: vehicles.bmw,
      quote_expires_at: new Date(`${in14Days}T23:59:59Z`).toISOString(),
      quote_sent_at: twoDaysAgo,
      quote_decided_at: yesterdayIso,
      quote_decision: "approved",
      quote_details: {
        studio: OPEN_STUDIO_NAME,
        vehicle: { brand: "BMW", model: "320i", plate: "ABC4D21" },
        lines: [{ service: services.polimento, name: "Polimento Técnico + Vitrificação 9H", description: "", quantity: 1, unit_cents: 185000 }],
      },
      snapshot: { title: "Polimento Técnico + Vitrificação 9H · BMW 320i", client_name: "Rafael Mendes", amount_cents: 185000, expires_on: in14Days },
    },
    {
      id: quotes.camila,
      organization_id: OPEN_STUDIO_ORG_ID,
      kind: "quote",
      title: "PPF Frontal Completo · Porsche Macan",
      contact_id: contacts.camila,
      created_at: twoDaysAgo,
      current_version: 1,
      version: 1,
      approved_version: 1,
      quote_asset_id: vehicles.porsche,
      quote_expires_at: new Date(`${in30Days}T23:59:59Z`).toISOString(),
      quote_sent_at: twoDaysAgo,
      quote_decided_at: yesterdayIso,
      quote_decision: "approved",
      quote_details: {
        studio: OPEN_STUDIO_NAME,
        vehicle: { brand: "Porsche", model: "Macan", plate: "XYZ9K88" },
        lines: [{ service: services.ppf, name: "PPF Frontal Completo", description: "", quantity: 1, unit_cents: 540000 }],
      },
      snapshot: { title: "PPF Frontal Completo · Porsche Macan", client_name: "Camila Rocha", amount_cents: 540000, expires_on: in30Days },
    },
    {
      id: quotes.mariana,
      organization_id: OPEN_STUDIO_ORG_ID,
      kind: "quote",
      title: "Higienização Interna + Selante · Audi Q3",
      contact_id: contacts.mariana,
      created_at: fourDaysAgo,
      current_version: 1,
      version: 1,
      approved_version: null,
      quote_asset_id: vehicles.audi,
      quote_expires_at: new Date(`${in14Days}T23:59:59Z`).toISOString(),
      quote_sent_at: fourDaysAgo,
      quote_decided_at: null,
      quote_details: {
        studio: OPEN_STUDIO_NAME,
        vehicle: { brand: "Audi", model: "Q3", plate: "JKL2M10" },
        lines: [{ service: services.higienizacao, name: "Higienização Interna + Selante", description: "", quantity: 1, unit_cents: 45000 }],
      },
      snapshot: { title: "Higienização Interna + Selante · Audi Q3", client_name: "Mariana Costa", amount_cents: 45000, expires_on: in14Days },
    },
    {
      id: quotes.bruno,
      organization_id: OPEN_STUDIO_ORG_ID,
      kind: "quote",
      title: "Manutenção de Vitrificação · Jeep Compass",
      contact_id: contacts.bruno,
      created_at: morningIso,
      current_version: 1,
      version: 1,
      approved_version: null,
      quote_asset_id: vehicles.jeep,
      quote_expires_at: new Date(`${in14Days}T23:59:59Z`).toISOString(),
      quote_sent_at: null,
      quote_decided_at: null,
      quote_details: {
        studio: OPEN_STUDIO_NAME,
        vehicle: { brand: "Jeep", model: "Compass", plate: "MNO7P33" },
        lines: [{ service: services.manutencao, name: "Manutenção de Vitrificação", description: "", quantity: 1, unit_cents: 62000 }],
      },
      snapshot: { title: "Manutenção de Vitrificação · Jeep Compass", client_name: "Bruno Almeida", amount_cents: 62000, expires_on: in14Days },
    },
  ];
  for (const quote of quoteSeeds) store.quotes.set(quote.id, quote);
}

export async function handleQuotesRest(ctx: RestContext): Promise<Response | null> {
  const { request, method, pathname, searchParams, store } = ctx;
  if (pathname !== "/rest/v1/studio_quote_listing" || (method !== "GET" && method !== "HEAD")) {
    return null;
  }

  const orgFilter = searchParams.get("organization_id");
  const idFilter = searchParams.get("id");
  const contactFilter = searchParams.get("contact_id");
  const statusFilter = searchParams.get("status");
  const rows = [...store.quotes.values()]
    .filter(quote =>
      matchesFilter(orgFilter, quote.organization_id) &&
      matchesFilter(idFilter, quote.id) &&
      matchesFilter(contactFilter, quote.contact_id) &&
      matchesFilter(statusFilter, quoteStatus(quote)),
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map(quote => ({
      ...quote,
      status: quoteStatus(quote),
      client_name: quote.snapshot.client_name,
      expires_on: quote.snapshot.expires_on,
      total_cents: quote.snapshot.amount_cents,
    }));
  return postgrestRows(request, method, searchParams, rows);
}

export function handleQuotesRpc(rpcName: string, body: AnyRow, store: OpenStudioStore): Response | null {
  switch (rpcName) {
    case "save_studio_quote": {
      const docId = typeof body.document === "string" ? body.document : null;
      const expected = typeof body.expected === "number" ? body.expected : null;
      const requestId = String(body.request ?? "");
      const contactId = String(body.contact ?? "");
      const assetId = String(body.asset ?? "");
      const title = String(body.title ?? "");
      const expiresOn = String(body.expires_on ?? addDaysYmd(saoPauloTodayYmd(), 7));
      const rawLines = Array.isArray(body.lines) ? body.lines as StudioQuoteInput["lines"] : [];
      const contact = store.contacts.get(contactId);
      const asset = store.assets.get(assetId);
      if (!contact || !asset || asset.contact_id !== contactId) return jsonResponse(404, { code: "P0002" });
      if (rawLines.some(line => !store.services.get(line.service)?.active)) return jsonResponse(404, { code: "P0002" });
      const previous = docId ? store.quotes.get(docId) : undefined;
      if (docId && !previous) return jsonResponse(404, { code: "P0002" });
      if (previous && (previous.quote_sent_at || previous.current_version !== expected)) {
        return jsonResponse(409, { code: "40001" });
      }
      const requestKey = `${OPEN_STUDIO_ORG_ID}:${requestId}`;
      if (requestId && store.quoteRequests.has(requestKey)) {
        return jsonResponse(200, store.quoteRequests.get(requestKey));
      }
      const id = docId ?? randomUUID();
      const version = (previous?.current_version ?? 0) + 1;
      const total = rawLines.reduce((sum, line) => sum + line.quantity * line.unit_cents, 0);
      const quoteDetails = {
        studio: store.businessProfile.business_name || OPEN_STUDIO_NAME,
        vehicle: { brand: asset.brand, model: asset.model, plate: asset.identifier },
        lines: rawLines.map(line => ({ ...line, name: store.services.get(line.service)!.name })),
      };
      store.quotes.set(id, {
        id,
        organization_id: OPEN_STUDIO_ORG_ID,
        kind: "quote",
        title,
        contact_id: contactId,
        created_at: previous?.created_at ?? new Date().toISOString(),
        current_version: version,
        version,
        approved_version: null,
        quote_asset_id: assetId,
        quote_expires_at: new Date(Date.parse(expiresOn) + 86_400_000).toISOString(),
        quote_sent_at: null,
        quote_decided_at: null,
        quote_details: quoteDetails,
        snapshot: { title, client_name: contact.name, amount_cents: total, expires_on: expiresOn },
      });
      if (requestId) store.quoteRequests.set(requestKey, id);
      return jsonResponse(200, id);
    }

    case "issue_studio_quote_link": {
      const docId = String(body.document ?? "");
      const expected = Number(body.expected ?? 0);
      const requirePhone = Boolean(body.require_phone);
      const quote = store.quotes.get(docId);
      if (!quote) return jsonResponse(404, { code: "P0002" });
      if (quote.current_version !== expected || !["draft", "sent"].includes(quoteStatus(quote))) {
        return jsonResponse(409, { code: "40001" });
      }
      const phone = store.contacts.get(quote.contact_id)?.phone ?? "";
      if (requirePhone && !phone) return jsonResponse(422, { code: "P0422" });
      const secret = randomBytes(32).toString("hex");
      store.quoteLinks.set(quoteHash(secret), { id: docId, version: expected });
      quote.quote_sent_at ??= new Date().toISOString();
      return jsonResponse(200, { token: secret, phone });
    }

    case "read_studio_quote_receipt": {
      const pOrg = typeof body.p_org === "string" ? body.p_org : "";
      const pDocId = typeof body.p_document_id === "string" ? body.p_document_id : "";
      if (!pOrg || pOrg !== OPEN_STUDIO_ORG_ID) {
        return jsonResponse(403, { code: "42501" });
      }
      const quote = pDocId ? store.quotes.get(pDocId) : undefined;
      if (!quote || quote.organization_id !== pOrg || quoteStatus(quote) !== "approved") {
        return jsonResponse(200, null);
      }
      return jsonResponse(200, approvedQuoteReceipt(store, pOrg, pDocId));
    }

    case "read_studio_quote_link":
    case "decide_studio_quote_link": {
      const secret = typeof body.token === "string" ? body.token : "";
      const decision = body.decision === "approved" || body.decision === "declined" ? body.decision : null;
      const link = secret ? store.quoteLinks.get(quoteHash(secret)) : undefined;
      const quote = link ? store.quotes.get(link.id) : undefined;
      const decide = rpcName === "decide_studio_quote_link";
      if (!quote || quote.current_version !== link?.version) {
        return jsonResponse(200, decide ? { error: "not_found" } : null);
      }
      const status = quoteStatus(quote);
      if (decide && decision) {
        if (status === "expired") return jsonResponse(200, { error: "quote_expired" });
        if (status !== "sent") return jsonResponse(200, { error: "quote_decided" });
        quote.quote_decision = decision;
        quote.quote_decided_at = new Date().toISOString();
        quote.approved_version = decision === "approved" ? quote.current_version : null;
        if (decision === "approved") {
          return jsonResponse(200, {
            status: "approved",
            ...approvedQuoteReceipt(store, quote.organization_id, quote.id),
          });
        }
        return jsonResponse(200, { status: decision });
      }
      const { studio, vehicle, lines } = quote.quote_details;
      return jsonResponse(200, {
        studio,
        vehicle,
        lines: lines.map(({ service: _service, ...line }) => {
          void _service;
          return line;
        }),
        status,
        total_cents: quote.snapshot.amount_cents,
        expires_on: quote.snapshot.expires_on,
        ...(status === "approved" ? approvedQuoteReceipt(store, quote.organization_id, quote.id) : {}),
      });
    }

    default:
      return null;
  }
}
