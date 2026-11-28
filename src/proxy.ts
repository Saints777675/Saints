import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { authConfiguration, internalDemoEnabled } from "@/config/environment";
import { supabaseFetch } from "@/lib/supabase-fetch";
import { sessionCookieOptions, sessionOnlyCookie } from "@/lib/session-cookies";
export async function proxy(request:NextRequest) {
  if (request.nextUrl.pathname.split("/")[1] === "demo") {
    const response = internalDemoEnabled()
      ? NextResponse.next()
      : NextResponse.redirect(new URL("/login", request.url));
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
  let response=NextResponse.next({request});
  const auth = authConfiguration();
  if(auth){
    const sessionOnly = request.cookies.get(sessionOnlyCookie)?.value === "1";
    const client=createServerClient(auth.provider,auth.key,{global:{fetch:supabaseFetch},cookieOptions:auth.cookieOptions,cookies:{
      getAll:()=>request.cookies.getAll(),
      setAll(values,headers){
        for(const {name,value} of values) request.cookies.set(name,value);
        response=NextResponse.next({request});
        for(const {name,value,options} of values) response.cookies.set(name,value,sessionCookieOptions(options,sessionOnly));
        for(const [key,value] of Object.entries(headers ?? {})) response.headers.set(key,value);
      },
    }});
    await client.auth.getUser();
  }
  response.headers.set("Cache-Control","private, no-store");
  return response;
}
export const config={matcher:["/app/:path*","/demo/:path*","/onboarding","/login","/register","/reset-password"]};
