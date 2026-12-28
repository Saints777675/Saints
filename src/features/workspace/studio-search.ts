import type { AutomotiveSearchKind, SearchItem } from "./command-catalog";

export type AutomotiveContactRecord = {
  id: string;
  name: string;
  phone?: string | null;
};

export type AutomotiveVehicleRecord = {
  id: string;
  contact_id: string;
  identifier: string;
  brand: string;
  model: string;
  color?: string | null;
  year?: number | null;
};

export type AutomotiveQuoteRecord = {
  id: string;
  title: string;
  contact_id: string;
  client_name?: string | null;
  vehicle?: {
    brand?: string;
    model?: string;
    plate?: string;
  } | null;
};

export type AutomotiveSearchInput = {
  term: string;
  kind: AutomotiveSearchKind | string;
  page?: number;
  contacts: readonly AutomotiveContactRecord[];
  vehicles: readonly AutomotiveVehicleRecord[];
  quotes: readonly AutomotiveQuoteRecord[];
};

const PAGE_SIZE = 12;
const MAX_PAGE = 40;

export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeCompactSearch(value: string): string {
  return normalizeSearchText(value).replace(/[\s-]+/g, "");
}

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

function matchTextScore(
  candidates: readonly (string | null | undefined)[],
  needleText: string,
  needleCompact: string,
): number {
  let best = 0;
  for (const raw of candidates) {
    if (!raw) continue;
    if (needleText.length >= 2) {
      const text = normalizeSearchText(raw);
      if (text === needleText) best = Math.max(best, 3);
      else if (text.startsWith(needleText)) best = Math.max(best, 2);
      else if (text.includes(needleText)) best = Math.max(best, 1);
    }
    if (needleCompact.length >= 2) {
      const compact = normalizeCompactSearch(raw);
      if (compact === needleCompact) best = Math.max(best, 3);
      else if (compact.startsWith(needleCompact)) best = Math.max(best, 2);
      else if (compact.includes(needleCompact)) best = Math.max(best, 1);
    }
  }
  return best;
}

function matchPhoneScore(phone: string | null | undefined, needleDigits: string): number {
  if (!phone || needleDigits.length < 4) return 0;
  const contactDigits = digitsOnly(phone);
  if (!contactDigits) return 0;
  const localContact = contactDigits.replace(/^55(?=\d{10,11}$)/, "");
  const localNeedle = needleDigits.replace(/^55(?=\d{10,11}$)/, "");
  let best = 0;
  for (const contactCandidate of [contactDigits, localContact]) {
    for (const needleCandidate of [needleDigits, localNeedle]) {
      if (needleCandidate.length < 4 || !contactCandidate) continue;
      if (contactCandidate === needleCandidate) best = Math.max(best, 3);
      else if (contactCandidate.startsWith(needleCandidate)) best = Math.max(best, 2);
      else if (contactCandidate.includes(needleCandidate)) best = Math.max(best, 1);
    }
  }
  return best;
}

export function searchAutomotiveRecords({
  term,
  kind,
  page = 0,
  contacts,
  vehicles,
  quotes,
}: AutomotiveSearchInput): { items: SearchItem[]; hasMore: boolean } {
  if (kind !== "all" && kind !== "customer" && kind !== "vehicle" && kind !== "quote") {
    return { items: [], hasMore: false };
  }

  const trimmed = term.trim();
  const needleText = normalizeSearchText(trimmed);
  const needleCompact = normalizeCompactSearch(trimmed);
  const needleDigits = digitsOnly(trimmed);
  const compactAlnum = needleCompact.replace(/[^\p{L}\p{N}]/gu, "");
  const isPhoneQuery = /^[+0-9().\s-]+$/.test(trimmed) && needleDigits.length >= 4;
  const hasSearchableText = needleCompact.length >= 2 && compactAlnum.length >= 2;

  if (!hasSearchableText && !isPhoneQuery) {
    return { items: [], hasMore: false };
  }

  const activeTextNeedle = hasSearchableText ? needleText : "";
  const activeCompactNeedle = hasSearchableText ? needleCompact : "";
  const contactNames = new Map<string, string>();
  for (const contact of contacts) {
    contactNames.set(contact.id, contact.name);
  }

  const ranked: Array<{ score: number; item: SearchItem }> = [];

  if (kind === "all" || kind === "customer") {
    for (const contact of contacts) {
      const nameScore = hasSearchableText
        ? matchTextScore([contact.name], activeTextNeedle, activeCompactNeedle)
        : 0;
      const phoneScore = isPhoneQuery ? matchPhoneScore(contact.phone, needleDigits) : 0;
      const score = Math.max(nameScore, phoneScore);
      if (score <= 0) continue;
      ranked.push({
        score,
        item: {
          kind: "customer",
          resource_id: contact.id,
          model_id: null,
          title: contact.phone ? `${contact.name} · ${contact.phone}` : contact.name,
        },
      });
    }
  }

  if (kind === "all" || kind === "vehicle") {
    for (const vehicle of vehicles) {
      const ownerName = contactNames.get(vehicle.contact_id);
      const score = hasSearchableText
        ? matchTextScore(
            [
              vehicle.identifier,
              vehicle.brand,
              vehicle.model,
              vehicle.color,
              `${vehicle.brand} ${vehicle.model}`,
              `${vehicle.brand} ${vehicle.model} ${vehicle.identifier}`,
              ownerName,
            ],
            activeTextNeedle,
            activeCompactNeedle,
          )
        : 0;
      if (score <= 0) continue;
      ranked.push({
        score,
        item: {
          kind: "vehicle",
          resource_id: vehicle.id,
          model_id: vehicle.contact_id,
          title: `${vehicle.brand} ${vehicle.model} · ${vehicle.identifier}${ownerName ? ` · ${ownerName}` : ""}`,
        },
      });
    }
  }

  if (kind === "all" || kind === "quote") {
    for (const quote of quotes) {
      const clientName = quote.client_name ?? contactNames.get(quote.contact_id) ?? null;
      const plate = quote.vehicle?.plate?.trim() || null;
      const score = hasSearchableText
        ? matchTextScore(
            [
              quote.title,
              clientName,
              plate,
              quote.vehicle?.brand,
              quote.vehicle?.model,
            ],
            activeTextNeedle,
            activeCompactNeedle,
          )
        : 0;
      if (score <= 0) continue;
      ranked.push({
        score,
        item: {
          kind: "quote",
          resource_id: quote.id,
          model_id: null,
          title: `${quote.title}${plate ? ` · ${plate}` : ""}`,
        },
      });
    }
  }

  ranked.sort(
    (left, right) =>
      right.score - left.score ||
      left.item.title.localeCompare(right.item.title, "pt-BR") ||
      left.item.kind.localeCompare(right.item.kind) ||
      left.item.resource_id.localeCompare(right.item.resource_id),
  );

  const safePage = Number.isInteger(page) && page >= 0 ? page : 0;
  if (safePage > MAX_PAGE) {
    return { items: [], hasMore: false };
  }
  const offset = safePage * PAGE_SIZE;
  const items = ranked.slice(offset, offset + PAGE_SIZE).map((entry) => entry.item);
  const hasMore = ranked.length > offset + PAGE_SIZE && safePage < MAX_PAGE;
  return { items, hasMore };
}
