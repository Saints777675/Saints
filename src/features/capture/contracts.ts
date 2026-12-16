import { z } from "../../lib/validation.mjs";

export const capturePrefix = "/p/";
export const captureSlug = z.string().regex(/^p-[a-f0-9]{24}$/u);
export const captureEvent = z.strictObject({ kind: z.enum(["visit", "whatsapp_click"]) });

export function normalizeWhatsApp(input: string): string | undefined {
  const value = input.trim();
  if (!value) return "";
  if (!/^\+[0-9 ().-]+$/u.test(value)) return;
  const formatted = value.replace(/[ ().-]/gu, "");
  return /^\+[1-9][0-9]{7,14}$/u.test(formatted) ? formatted : undefined;
}

function storedOptionalText(maximum: number) {
  return z.string().refine(value => [...value].length <= maximum).trim();
}

export const captureContent = z.object({
  business_name: z.string().transform(value => value.replace(/^ +| +$/gu, "")).refine(value => {
    const length = [...value].length;
    return length >= 2 && length <= 100;
  }),
  services: storedOptionalText(2000),
  hours: storedOptionalText(300),
  location: storedOptionalText(300),
  whatsapp_number: z.string().regex(/^(?:\+[1-9][0-9]{7,14})?$/u),
  whatsapp_message: storedOptionalText(240),
});
export type CaptureContent = z.infer<typeof captureContent>;

export function whatsappHref(number: string, message: string) {
  if (!/^\+[1-9][0-9]{7,14}$/u.test(number)) return undefined;
  return "https://wa.me/" + number.slice(1) + (message ? "?text=" + encodeURIComponent(message) : "");
}

export const captureCommand = z.object({
  operation: z.enum(["approve", "publish", "withdraw"]),
  expectedPage: z.number().int().min(0),
  expectedProfile: z.number().int().min(1),
});
