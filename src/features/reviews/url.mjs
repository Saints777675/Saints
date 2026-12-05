const gPagePattern = /^\/r\/[A-Za-z0-9_-]{3,80}\/review$/;
const placeIdPattern = /^[A-Za-z0-9_-]{10,120}$/;

const singleLine = value =>
  Array.from(value).every(character => character >= " " && character.charCodeAt(0) !== 127);

export function parseGoogleReviewUrl(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 300 || /\s/.test(trimmed) || !singleLine(trimmed)) return null;
  const parsed = URL.parse(trimmed);
  if (!parsed || parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.port || parsed.hash) {
    return null;
  }
  const host = parsed.hostname.toLowerCase();
  if (host === "g.page") {
    if (!gPagePattern.test(parsed.pathname) || parsed.search) return null;
    return `https://g.page${parsed.pathname}`;
  }
  if (host === "search.google.com") {
    if (parsed.pathname !== "/local/writereview") return null;
    const keys = [...parsed.searchParams.keys()];
    const placeId = parsed.searchParams.get("placeid") ?? "";
    if (keys.length !== 1 || keys[0] !== "placeid" || !placeIdPattern.test(placeId)) return null;
    return `https://search.google.com/local/writereview?placeid=${placeId}`;
  }
  return null;
}
