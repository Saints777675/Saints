import { createServerClient } from "@supabase/ssr";
import type { User } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { authConfiguration, parseSiteOrigin } from "@/config/environment";
import { isDemoMode } from "@/config/site";
import { supabaseFetch } from "@/lib/supabase-fetch";
import { sessionCookieOptions, sessionOnlyCookie } from "@/lib/session-cookies";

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
const authRoutes = new Set([
  "login",
  "register",
  "onboarding",
  "forgot-password",
  "reset-password",
  "verify-email",
  "convite",
  "auth",
]);
const sessionRefreshSections = new Set(["app", "onboarding", "login", "register", "reset-password"]);

export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = `default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self' https:; script-src 'self' 'nonce-${nonce}'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}; script-src-attr 'none'`;
  const section = request.nextUrl.pathname.split("/")[1];
  const baseOrigin = parseSiteOrigin(process.env.SITE_URL) ?? request.url;
  const demo = isDemoMode();

  function forward() {
    const headers = new Headers(request.headers);
    headers.set("x-saints-page", request.nextUrl.pathname);
    headers.set("Content-Security-Policy", policy);
    const response = NextResponse.next({ request: { headers } });
    response.headers.set(
      process.env.SAINTS_CSP_REPORT_ONLY === "1" ? "Content-Security-Policy-Report-Only" : "Content-Security-Policy",
      policy,
    );
    return response;
  }

  function redirectWithCookies(targetPath: string, source?: NextResponse) {
    const redirect = NextResponse.redirect(new URL(targetPath, baseOrigin));
    redirect.headers.set("Cache-Control", "private, no-store");
    if (source) {
      for (const cookie of source.cookies.getAll()) {
        redirect.cookies.set(cookie);
      }
    }
    return redirect;
  }

  if (demo && authRoutes.has(section)) {
    return redirectWithCookies("/app");
  }

  if (formerMarketing.has(section)) {
    return redirectWithCookies("/");
  }

  if (demo) {
    if (section === "app" && !studioPages.has(request.nextUrl.pathname)) {
      return redirectWithCookies("/app");
    }
    const response = forward();
    if (section === "app") {
      response.headers.set("Cache-Control", "private, no-store");
    }
    return response;
  }

  let response = forward();
  if (!sessionRefreshSections.has(section)) return response;

  let user: User | null = null;
  const auth = authConfiguration();
  if (auth) {
    const sessionOnly = request.cookies.get(sessionOnlyCookie)?.value === "1";
    const client = createServerClient(auth.provider, auth.key, {
      global: { fetch: supabaseFetch },
      cookieOptions: auth.cookieOptions,
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(values, headers) {
          for (const { name, value } of values) request.cookies.set(name, value);
          response = forward();
          for (const { name, value, options } of values) {
            response.cookies.set(name, value, sessionCookieOptions(options, sessionOnly));
          }
          for (const [key, value] of Object.entries(headers ?? {})) response.headers.set(key, value);
        },
      },
    });
    const { data, error } = await client.auth.getUser();
    user = !error ? data.user : null;
  }

  response.headers.set("Cache-Control", "private, no-store");

  if (section === "app") {
    if (!user) return redirectWithCookies("/login", response);
    if (!studioPages.has(request.nextUrl.pathname)) return redirectWithCookies("/app", response);
  }

  return response;
}

export const config = {
  matcher: ["/((?!api/|_next/|graphics/|icons/|manifest\\.webmanifest|favicon.ico|robots.txt|sitemap.xml).*)"],
};
