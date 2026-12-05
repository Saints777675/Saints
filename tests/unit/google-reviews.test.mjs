import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildNeutralReviewInviteText,
  checkInviteNeutrality,
  evaluateReviewEligibility,
  parseGoogleReviewUrl,
} from "../../src/features/reviews/validation.ts";

test("aceita apenas URLs oficiais do Google em HTTPS e rejeita outros domínios ou proxy aberto", () => {
  assert.equal(
    parseGoogleReviewUrl(" https://g.page/r/OficinaExemplo123/review "),
    "https://g.page/r/OficinaExemplo123/review",
  );
  assert.equal(
    parseGoogleReviewUrl("https://search.google.com/local/writereview?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4"),
    "https://search.google.com/local/writereview?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4",
  );

  for (const invalid of [
    "",
    "http://g.page/r/OficinaExemplo123/review",
    "https://g.page/r/OficinaExemplo123/review?extra=1",
    "https://g.page/r/OficinaExemplo123/review#hash",
    "https://search.google.com/local/writereview?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4&redirect=https://evil.example",
    "https://user:pass@g.page/r/OficinaExemplo123/review",
    "https://maps.evil.example/writereview",
    "https://bit.ly/avaliacao",
    "javascript:alert(1)",
  ]) {
    assert.equal(parseGoogleReviewUrl(invalid), null, invalid);
  }
});

test("gera convite neutro em português e bloqueia pedido de nota ou incentivo", () => {
  const named = buildNeutralReviewInviteText({
    businessName: "Oficina Horizonte",
    contactName: "Carla",
    reviewLink: "https://saints.example/r/abc123",
    feedbackLink: "https://saints.example/r/abc123/feedback",
  });
  assert.match(named, /Olá, Carla!/);
  assert.match(named, /Oficina Horizonte/);
  assert.match(named, /https:\/\/saints\.example\/r\/abc123/);
  assert.match(named, /https:\/\/saints\.example\/r\/abc123\/feedback/);
  assert.equal(checkInviteNeutrality(named), true);

  const unnamed = buildNeutralReviewInviteText({
    businessName: "Oficina Horizonte",
    contactName: "",
    reviewLink: "https://saints.example/r/abc123",
  });
  assert.match(unnamed, /^Olá!/);
  assert.equal(checkInviteNeutrality(unnamed), true);

  for (const biased of [
    "Avalie com 5 estrelas no Google: https://g.page/r/abc/review",
    "Deixe cinco estrelas para ganhar um desconto na próxima visita.",
    "Participe do sorteio enviando sua avaliação.",
    "Responda apenas se ficou satisfeito com o serviço.",
  ]) {
    assert.equal(checkInviteNeutrality(biased), false, biased);
  }
});

test("aplica o mesmo critério de elegibilidade para todos os clientes após conclusão", () => {
  const base = {
    outcome: "won",
    enabled: true,
    reviewUrl: "https://g.page/r/OficinaExemplo123/review",
    optedOut: false,
    hasActiveInvite: false,
    withinMinimumInterval: false,
  };
  assert.deepEqual(evaluateReviewEligibility(base), { eligible: true, reason: "eligible" });
  assert.deepEqual(evaluateReviewEligibility({ ...base, outcome: "open" }), { eligible: false, reason: "deal_not_won" });
  assert.deepEqual(evaluateReviewEligibility({ ...base, enabled: false }), { eligible: false, reason: "disabled_or_missing_url" });
  assert.deepEqual(evaluateReviewEligibility({ ...base, optedOut: true }), { eligible: false, reason: "opted_out" });
  assert.deepEqual(evaluateReviewEligibility({ ...base, hasActiveInvite: true }), { eligible: false, reason: "already_invited" });
  assert.deepEqual(evaluateReviewEligibility({ ...base, withinMinimumInterval: true }), { eligible: false, reason: "minimum_interval" });
});
