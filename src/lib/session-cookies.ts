import type { CookieOptions } from "@supabase/ssr";

export const sessionOnlyCookie = "saints-session-only";

export function sessionCookieOptions(options: CookieOptions, sessionOnly: boolean): CookieOptions {
  if (!sessionOnly || (options.maxAge !== undefined && options.maxAge <= 0)) return options;
  return {...options, maxAge: undefined, expires: undefined};
}
