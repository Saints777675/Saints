import { z } from "../../lib/validation.mjs";
import { parseGoogleReviewUrl } from "./url.mjs";

export { parseGoogleReviewUrl };

export const acceptedGoogleReviewDomains = [
  {
    host: "g.page",
    pattern: "https://g.page/r/<codigo>/review",
    source: "Google Business Profile (Pedir avaliações / Get more reviews)",
  },
  {
    host: "search.google.com",
    pattern: "https://search.google.com/local/writereview?placeid=<PlaceID>",
    source: "Google Business Profile / Google Maps Place ID",
  },
] as const;

export const privateFeedbackCategories = [
  "Atendimento",
  "Qualidade do serviço",
  "Prazo e agendamento",
  "Sugestão de melhoria",
  "Outro comentário",
] as const;

const prohibitedInviteTerms = [
  /5\s*estrelas?/iu,
  /cinco\s+estrelas?/iu,
  /nota\s*(?:10|dez|m[aá]xima)/iu,
  /apenas\s+(?:se|quando)\s+(?:gostou|ficou\s+satisfeito)/iu,
  /s[oó]\s+(?:se|quando)\s+(?:gostou|ficou\s+satisfeito)/iu,
  /\b(?:desconto|brinde|cupom|sorteio|cashback|pr[eê]mio)\b/iu,
];

export function checkInviteNeutrality(text: string): boolean {
  const normalized = text.trim();
  if (normalized.length < 10 || normalized.length > 1200) return false;
  return !prohibitedInviteTerms.some(pattern => pattern.test(normalized));
}

export function buildNeutralReviewInviteText({
  businessName,
  contactName,
  reviewLink,
  feedbackLink,
}: {
  businessName: string;
  contactName?: string | null;
  reviewLink: string;
  feedbackLink?: string;
}): string {
  const cleanBusiness = businessName.trim() || "nossa empresa";
  const cleanContact = (contactName ?? "").trim();
  const greeting = cleanContact ? `, ${cleanContact}` : "";
  const lines = [
    `Olá${greeting}! Obrigado por escolher ${cleanBusiness}.`,
    `Quando puder, compartilhe sua opinião sincera sobre o atendimento no Google: ${reviewLink}`,
  ];
  if (feedbackLink) {
    lines.push(`Se preferir também enviar um comentário reservado para nossa equipe, acesse: ${feedbackLink}`);
  }
  return lines.join("\n\n");
}

export type EligibilityInput = {
  outcome: "open" | "won" | "lost";
  enabled: boolean;
  reviewUrl: string;
  optedOut: boolean;
  hasActiveInvite: boolean;
  withinMinimumInterval: boolean;
};

export type EligibilityReason =
  | "eligible"
  | "deal_not_won"
  | "disabled_or_missing_url"
  | "opted_out"
  | "already_invited"
  | "minimum_interval";

export function evaluateReviewEligibility(input: EligibilityInput): { eligible: boolean; reason: EligibilityReason } {
  if (input.outcome !== "won") return { eligible: false, reason: "deal_not_won" };
  if (!input.enabled || !parseGoogleReviewUrl(input.reviewUrl)) {
    return { eligible: false, reason: "disabled_or_missing_url" };
  }
  if (input.optedOut) return { eligible: false, reason: "opted_out" };
  if (input.hasActiveInvite) return { eligible: false, reason: "already_invited" };
  if (input.withinMinimumInterval) return { eligible: false, reason: "minimum_interval" };
  return { eligible: true, reason: "eligible" };
}

export const privateFeedbackInput = z.object({
  category: z.enum(privateFeedbackCategories),
  message: z.string().trim().min(10).max(1000),
});
