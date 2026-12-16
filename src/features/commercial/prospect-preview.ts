import { z } from "../../lib/validation.mjs";

export const prospectFields = [
  { key: "business_name", label: "Nome da empresa", max: 120 },
  { key: "services", label: "Serviços", max: 1000 },
  { key: "address", label: "Endereço", max: 300 },
  { key: "hours", label: "Horários", max: 400 },
] as const;

export const prospectValues = z.strictObject({
  business_name: z.string().trim().max(120),
  services: z.string().trim().max(1000),
  address: z.string().trim().max(300),
  hours: z.string().trim().max(400),
});
export type ProspectValues = z.infer<typeof prospectValues>;
const prospectField = z.enum(["business_name", "services", "address", "hours"]);
export const prospectSources = { instagram: "Instagram", maps: "Google Maps" } as const;
export type ProspectSource = keyof typeof prospectSources;
export type ProspectLink = { source: ProspectSource; url: string };

const mapHosts = new Set(["google.com", "www.google.com", "maps.google.com", "google.com.br", "www.google.com.br", "maps.google.com.br"]);
const instagramReserved = new Set(["accounts", "explore", "p", "reel", "reels", "stories", "direct", "about", "api", "tv", "share", "developer", "web"]);

export function validateProspectLink(input: string): ProspectLink | null {
  const value = input.trim();
  if (value.length > 1200 || !/^https:\/\/[a-z.]+(?:[/#?]|$)/i.test(value) || /[\\\u0000-\u0020\u007f]/u.test(value)) return null;
  let url: URL;
  try { url = new URL(value); } catch { return null; }
  const host = url.hostname;
  if (host === "instagram.com" || host === "www.instagram.com") {
    const username = /^\/([a-z0-9_.]{1,30})\/?$/i.exec(url.pathname)?.[1].toLowerCase();
    if (!username || instagramReserved.has(username) || username.startsWith(".") || username.endsWith(".")) return null;
    return { source: "instagram", url: `https://www.instagram.com/${username}/` };
  }
  if ((host === "maps.app.goo.gl" && /^\/[A-Za-z0-9_-]{4,100}\/?$/.test(url.pathname)) ||
      (host === "goo.gl" && /^\/maps\/[A-Za-z0-9_-]{4,100}\/?$/.test(url.pathname))) {
    return { source: "maps", url: url.origin + url.pathname };
  }
  if (!mapHosts.has(host)) return null;
  const place = /^\/maps\/place\/([^/]{1,300})(?:\/|$)/.exec(url.pathname)?.[1];
  const placeId = url.searchParams.get("query_place_id");
  const cid = url.searchParams.get("cid");
  if (placeId && /^[A-Za-z0-9_-]{5,160}$/.test(placeId) && /^\/maps(?:\/search)?\/?$/.test(url.pathname)) {
    return { source: "maps", url: "https://www.google.com/maps/search/?api=1&query=Local&query_place_id=" + placeId };
  }
  if (cid && /^\d{1,20}$/.test(cid) && (url.pathname === "/maps" || url.pathname === "/maps/" || (host.startsWith("maps.") && url.pathname === "/"))) {
    return { source: "maps", url: "https://maps.google.com/?cid=" + cid };
  }
  const query = (url.searchParams.get("query") ?? url.searchParams.get("q"))?.trim();
  if (query && query.length <= 120 && !/[\u0000-\u001f\u007f]/u.test(query) &&
      (/^\/maps(?:\/search)?\/?$/.test(url.pathname) || (host.startsWith("maps.") && url.pathname === "/"))) {
    const canonical = "https://www.google.com/maps/search/?" + new URLSearchParams({ api: "1", query });
    return canonical.length <= 700 ? { source: "maps", url: canonical } : null;
  }
  if (!place) return null;
  try {
    const decoded = decodeURIComponent(place);
    if (decoded === "." || decoded === ".." || /[/\\\u0000-\u001f\u007f]/u.test(decoded)) return null;
  } catch { return null; }
  const details = /\/data=([!A-Za-z0-9_.:@,%+-]{1,320})(?:\/|$)/.exec(url.pathname)?.[1];
  return { source: "maps", url: `https://www.google.com/maps/place/${place}/${details ? "data=" + details : ""}` };
}

const lead = z.uuid();
const id = z.uuid();
export const prospectCommand = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("read"), lead }),
  z.strictObject({ action: z.literal("create"), lead, link: z.string().trim().min(1).max(1200) }),
  z.strictObject({ action: z.literal("review"), lead, id, values: prospectValues.refine(values => Object.values(values).some(Boolean)) }),
  z.strictObject({ action: z.literal("pilot"), lead, id, advanced: z.boolean() }),
  z.strictObject({ action: z.literal("delete"), lead, id }),
]);
export type ProspectCommand = z.infer<typeof prospectCommand>;

export const prospectPreview = z.object({
  ...prospectValues.shape,
  id,
  status: z.enum(["draft", "reviewed"]),
  source: z.enum(["instagram", "maps"]),
  source_url: z.string(),
  import_state: z.enum(["disabled", "unavailable", "simulated"]),
  consulted_on: z.iso.date().nullable(),
  sourced_fields: z.array(prospectField),
  preparation_seconds: z.number().int().nonnegative().nullable(),
  mode: z.enum(["imported", "manual"]).nullable(),
  advanced_to_pilot: z.boolean(),
});
export type ProspectPreview = z.infer<typeof prospectPreview>;

export function prospectPreviewUrl(organization: string, lead: string) {
  return `/app/sales/leads/${lead}/preview?` + new URLSearchParams({ organization });
}
