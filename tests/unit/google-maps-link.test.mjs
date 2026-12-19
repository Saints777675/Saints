import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildGoogleMapsPlaceUrl,
  buildGoogleMapsReviewMessage,
  buildGoogleMapsWhatsAppUrl,
  formatStudioLocationLine,
  parseStudioLocationLine,
  resolveStudioGoogleMapsReviewUrl,
} from "../../src/features/reviews/google-maps-link.ts";

test("formatStudioLocationLine e parseStudioLocationLine preservam endereço e localização", () => {
  const combined = formatStudioLocationLine({
    address: "Av. Central, 1240",
    location: "Laranjeiras, Serra - ES",
  });
  assert.equal(combined, "Av. Central, 1240 · Laranjeiras, Serra - ES");
  assert.deepEqual(parseStudioLocationLine(combined), {
    address: "Av. Central, 1240",
    location: "Laranjeiras, Serra - ES",
  });
});

test("buildGoogleMapsPlaceUrl gera URL oficial do Google Maps a partir do endereço cadastrado", () => {
  const url = buildGoogleMapsPlaceUrl({
    studioName: "Studio Prime Detailing",
    address: "Av. Central, 1240",
    location: "Laranjeiras, Serra - ES",
  });
  assert.ok(url);
  const parsed = new URL(url);
  assert.equal(parsed.origin, "https://www.google.com");
  assert.equal(parsed.pathname, "/maps/search/");
  assert.equal(parsed.searchParams.get("api"), "1");
  assert.equal(parsed.searchParams.get("query"), "Studio Prime Detailing - Av. Central, 1240 · Laranjeiras, Serra - ES");

  assert.equal(buildGoogleMapsPlaceUrl({ studioName: "Studio Sem Endereço" }), null);
});

test("resolveStudioGoogleMapsReviewUrl prioriza link direto oficial quando configurado", () => {
  const withDirect = resolveStudioGoogleMapsReviewUrl({
    studioName: "Studio Prime",
    address: "Av. Central, 1240",
    directReviewUrl: "https://g.page/r/StudioPrime123/review",
  });
  assert.equal(withDirect.recommendedUrl, "https://g.page/r/StudioPrime123/review");
  assert.ok(withDirect.mapsUrl?.startsWith("https://www.google.com/maps/search/?"));
});

test("buildGoogleMapsReviewMessage e buildGoogleMapsWhatsAppUrl montam convite manual seguro", () => {
  const msg = buildGoogleMapsReviewMessage({
    studioName: "Studio Prime",
    mapsUrl: "https://www.google.com/maps/search/?api=1&query=Studio+Prime",
    clientName: "Marina",
  });
  assert.match(msg, /Olá, Marina!/);
  assert.match(msg, /Studio Prime/);
  assert.match(msg, /https:\/\/www\.google\.com\/maps\/search/);

  const wa = buildGoogleMapsWhatsAppUrl("(27) 99799-5181", msg);
  assert.ok(wa?.startsWith("https://wa.me/5527997995181?text="));
});
