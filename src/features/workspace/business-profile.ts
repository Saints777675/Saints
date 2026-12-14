import { z } from "zod";

const singleLine = (value: string) => Array.from(value).every(character => character >= " " && character.charCodeAt(0) !== 127);

const pixKey = z.string().trim().max(77).transform((value, context) => {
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

export const businessProfileInput = z.object({
  business_name: z.string().trim().min(2).max(100),
  hours: z.string().trim().max(300),
  services: z.string().trim().max(2000),
  payment: z.string().trim().max(500),
  pix_key: pixKey.optional(),
  location: z.string().trim().max(300).refine(singleLine).optional(),
  scheduling: z.string().trim().max(400).refine(validScheduling).optional(),
});

export type BusinessProfile = Required<z.output<typeof businessProfileInput>>;

export const emptyBusinessProfile: BusinessProfile = {
  business_name:"", hours:"", services:"", payment:"", pix_key:"", location:"", scheduling:"",
};
