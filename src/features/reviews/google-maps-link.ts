import { parseGoogleReviewUrl } from "./url.mjs";

export type StudioEstablishmentInput = {
  studioName: string;
  address?: string;
  location?: string;
};

export function formatStudioLocationLine({
  address = "",
  location = "",
}: {
  address?: string;
  location?: string;
}): string {
  const cleanAddress = address.trim();
  const cleanLocation = location.trim();
  if (cleanAddress && cleanLocation) {
    if (cleanAddress.toLowerCase().includes(cleanLocation.toLowerCase())) {
      return cleanAddress.slice(0, 300);
    }
    return `${cleanAddress} · ${cleanLocation}`.slice(0, 300);
  }
  return (cleanAddress || cleanLocation).slice(0, 300);
}

export function parseStudioLocationLine(stored: string | null | undefined): {
  address: string;
  location: string;
} {
  const trimmed = (stored ?? "").trim();
  if (!trimmed) return { address: "", location: "" };
  const separator = trimmed.indexOf(" · ");
  if (separator === -1) return { address: trimmed, location: "" };
  return {
    address: trimmed.slice(0, separator).trim(),
    location: trimmed.slice(separator + 3).trim(),
  };
}

export function buildGoogleMapsPlaceUrl({
  studioName,
  address = "",
  location = "",
}: StudioEstablishmentInput): string | null {
  const place = formatStudioLocationLine({ address, location });
  if (!place) return null;
  const queryParts = [studioName.trim(), place].filter(Boolean);
  if (!queryParts.length) return null;
  const params = new URLSearchParams({
    api: "1",
    query: queryParts.join(" - "),
  });
  return `https://www.google.com/maps/search/?${params.toString()}`;
}

export function resolveStudioGoogleMapsReviewUrl({
  studioName,
  address = "",
  location = "",
  directReviewUrl = "",
}: StudioEstablishmentInput & { directReviewUrl?: string }): {
  mapsUrl: string | null;
  directReviewUrl: string | null;
  recommendedUrl: string | null;
} {
  const mapsUrl = buildGoogleMapsPlaceUrl({ studioName, address, location });
  const parsedDirect = parseGoogleReviewUrl(directReviewUrl);
  return {
    mapsUrl,
    directReviewUrl: parsedDirect,
    recommendedUrl: parsedDirect ?? mapsUrl,
  };
}

export function buildGoogleMapsReviewMessage({
  studioName,
  mapsUrl,
  clientName,
}: {
  studioName: string;
  mapsUrl: string;
  clientName?: string;
}): string {
  const greeting = clientName?.trim() ? `Olá, ${clientName.trim()}!` : "Olá!";
  return `${greeting} Obrigado por confiar seu veículo à ${studioName.trim()}. Se puder deixar sua avaliação no Google Maps, ajuda muito o nosso estúdio: ${mapsUrl}`;
}

export function buildGoogleMapsWhatsAppUrl(phone: string, message: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (!digits) {
    return `https://wa.me/?text=${encodeURIComponent(message)}`;
  }
  const normalized = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
  if (normalized.length < 10 || normalized.length > 15) return null;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}
