import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { authConfiguration, internalDemoEnabled, parseSiteOrigin } from "@/config/environment";
import { supabaseFetch } from "@/lib/supabase-fetch";
import { sessionCookieOptions, sessionOnlyCookie } from "@/lib/session-cookies";
export async function proxy(request:NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = `frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'; script-src 'self' 'nonce-${nonce}'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}; script-src-attr 'none'`;
  function forward() {
    const headers = new Headers(request.headers);
    headers.set("Content-Security-Policy", policy);
    const response = NextResponse.next({request:{headers}});
    response.headers.set(process.env.SAINTS_CSP_REPORT_ONLY === "1" ? "Content-Security-Policy-Report-Only" : "Content-Security-Policy", policy);
    return response;
  }
  const section = request.nextUrl.pathname.split("/")[1];
  if (section === "demo") {
    const response = internalDemoEnabled()
      ? forward()
      : NextResponse.redirect(new URL("/login", parseSiteOrigin(process.env.SITE_URL) ?? request.url));
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
  let response=forward();
  if (section === "p") {
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  }
  if (!["app","onboarding","login","register","reset-password"].includes(section)) return response;
  const auth = authConfiguration();
  if(auth){
    const sessionOnly = request.cookies.get(sessionOnlyCookie)?.value === "1";
    const client=createServerClient(auth.provider,auth.key,{global:{fetch:supabaseFetch},cookieOptions:auth.cookieOptions,cookies:{
      getAll:()=>request.cookies.getAll(),
      setAll(values,headers){
        for(const {name,value} of values) request.cookies.set(name,value);
        response=forward();
        for(const {name,value,options} of values) response.cookies.set(name,value,sessionCookieOptions(options,sessionOnly));
        for(const [key,value] of Object.entries(headers ?? {})) response.headers.set(key,value);
      },
    }});
    await client.auth.getUser();
  }
  response.headers.set("Cache-Control","private, no-store");
  return response;
}
export const config={matcher:["/((?!api/|_next/|graphics/|favicon.ico|robots.txt|sitemap.xml).*)"]};
