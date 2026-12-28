import { z } from "../../lib/validation.mjs";
import { parseGoogleReviewUrl } from "../reviews/url.mjs";

const singleLine = (value: string) => Array.from(value).every(character => character >= " " && character.charCodeAt(0) !== 127);

export const pixKey = z.string().trim().max(77).transform((value, context) => {
  if (!value) return "";
  const canonical = value.toLowerCase();
  if (z.email().safeParse(canonical).success || z.guid().safeParse(canonical).success) return canonical;
  const document = value.replace(/[.\-/\s]/gu, "").toUpperCase();
  if (/^(?:\d{11}|[A-Z0-9]{12}\d{2})$/u.test(document)) return document;
  const phone = value.replace(/[ ()-]/gu, "");
  if (/^\+[1-9]\d{1,14}$/u.test(phone)) return phone;
  context.addIssue({code:"custom",message:"Informe uma chave Pix no formato CPF, CNPJ, e-mail, telefone com código do país ou chave aleatória."});
  return z.NEVER;
});

function validScheduling(value: string) {
  if (!singleLine(value.replace(/[\r\n\t]/gu, "")) || /\b(?:javascript|data|vbscript|file|ftp|mailto|tel):/iu.test(value)) return false;
  for (const link of value.match(/https?:\/\/[^\s]+|https?:\/\/?(?=\s|$)/giu) ?? []) {
    const url = URL.parse(link);
    if (!url || !["https:", "http:"].includes(url.protocol) || url.username || url.password) return false;
  }
  return !/^https?:/iu.test(value) || /^https?:\/\//iu.test(value);
}

const whatsappNumber = z.string().trim().max(40).transform((value, context) => {
  if (!value) return "";
  if (/^\+[0-9 ().-]+$/u.test(value)) {
    const formatted = value.replace(/[ ().-]/gu, "");
    if (/^\+[1-9][0-9]{7,14}$/u.test(formatted)) return formatted;
  }
  context.addIssue({ code: "custom", message: "Informe o WhatsApp com +, código do país e número." });
  return z.NEVER;
});

const googleReviewUrl = z.string().trim().max(300).transform((value, context) => {
  if (!value) return "";
  const normalized = parseGoogleReviewUrl(value);
  if (!normalized) {
    context.addIssue({
      code: "custom",
      message: "Informe um link oficial do Google em https://g.page/r/.../review ou https://search.google.com/local/writereview?placeid=...",
    });
    return z.NEVER;
  }
  return normalized;
});

export const businessProfileInput = z.object({
  business_name: z.string().trim().min(2).max(100),
  hours: z.string().trim().max(300),
  services: z.string().trim().max(2000),
  payment: z.string().trim().max(500),
  pix_key: pixKey.optional(),
  location: z.string().trim().max(300).refine(singleLine).optional(),
  scheduling: z.string().trim().max(400).refine(validScheduling).optional(),
  whatsapp_number: whatsappNumber.optional(),
  whatsapp_message: z.string().trim().max(240).optional(),
  capture_revision: z.number().int().min(1).optional(),
  google_review_url: googleReviewUrl.optional(),
  google_reviews_enabled: z.boolean().optional(),
  google_reviews_min_interval_days: z.coerce.number().int().min(1).max(365).optional(),
  google_reviews_auto_on_won: z.boolean().optional(),
}).superRefine((data, context) => {
  if (data.google_reviews_enabled && !data.google_review_url) {
    context.addIssue({
      code: "custom",
      path: ["google_review_url"],
      message: "Informe o link oficial de avaliação do Google antes de ativar os convites.",
    });
  }
});

export type BusinessProfile = Required<z.output<typeof businessProfileInput>>;

export const emptyBusinessProfile: BusinessProfile = {
  business_name: "",
  hours: "",
  services: "",
  payment: "",
  pix_key: "",
  location: "",
  scheduling: "",
  whatsapp_number: "",
  whatsapp_message: "",
  capture_revision: 1,
  google_review_url: "",
  google_reviews_enabled: false,
  google_reviews_min_interval_days: 30,
  google_reviews_auto_on_won: false,
};
