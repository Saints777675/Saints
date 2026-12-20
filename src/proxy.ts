import { NextResponse, type NextRequest } from "next/server";
import { parseSiteOrigin } from "@/config/environment";

const studioPages = new Set([
  "/app",
  "/app/agenda",
  "/app/assistant",
  "/app/pilot",
  "/app/sales/proposals",
  "/app/sales/contacts",
  "/app/settings/workspace",
  "/app/settings",
]);
const formerMarketing = new Set([
  "platform",
  "solutions",
  "features",
  "how-it-works",
  "pricing",
  "help",
  "design-system",
  "demo",
  "p",
  "r",
]);
const removedAuthRoutes = new Set([
  "login",
  "register",
  "onboarding",
  "forgot-password",
  "reset-password",
  "verify-email",
  "convite",
  "auth",
]);

export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = `frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'; script-src 'self' 'nonce-${nonce}'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}; script-src-attr 'none'`;
  const section = request.nextUrl.pathname.split("/")[1];
  const baseOrigin = parseSiteOrigin(process.env.SITE_URL) ?? request.url;

  if (removedAuthRoutes.has(section)) {
    const response = NextResponse.redirect(new URL("/app", baseOrigin));
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }

  if (formerMarketing.has(section) || (section === "app" && !studioPages.has(request.nextUrl.pathname))) {
    const response = NextResponse.redirect(new URL(section === "app" ? "/app" : "/", baseOrigin));
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }

  const headers = new Headers(request.headers);
  headers.set("x-saints-page", request.nextUrl.pathname);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set(
    process.env.SAINTS_CSP_REPORT_ONLY === "1" ? "Content-Security-Policy-Report-Only" : "Content-Security-Policy",
    policy,
  );
  if (section === "app") {
    response.headers.set("Cache-Control", "private, no-store");
  }
  return response;
}

export const config = {
  matcher: ["/((?!api/|_next/|graphics/|favicon.ico|robots.txt|sitemap.xml).*)"],
};
