import { NextRequest, NextResponse } from "next/server";
import { authClient, authEnabled } from "@/lib/auth";
import { siteOrigin } from "@/config/site";
import { postLoginWorkspace } from "@/server/modules/organizations/experience";

export async function GET(req: NextRequest) {
  const hash = req.nextUrl.searchParams.get("token_hash");
  const type = req.nextUrl.searchParams.get("type");
  const code = req.nextUrl.searchParams.get("code");
  const recovery = type === "recovery" || req.nextUrl.searchParams.get("flow") === "recovery";
  const oauth = req.nextUrl.searchParams.get("flow") === "oauth";
  let target = recovery ? "/forgot-password?invalid=1" : oauth ? "/login?invalid=1" : "/login";
  if (authEnabled()) {
    const client = await authClient();
    // Links de cadastro emitidos antes da mudança continuam válidos até expirar.
    if (hash && (type === "recovery" || type === "signup" || type === "email")) {
      const { error } = await client.auth.verifyOtp({ token_hash: hash, type });
      if (!error) target = type === "recovery" ? "/reset-password" : "/onboarding";
    } else if (code) {
      const { error } = await client.auth.exchangeCodeForSession(code);
      if (!error) target = recovery ? "/reset-password" : oauth ? await postLoginWorkspace() : "/onboarding";
    }
  }
  const response = NextResponse.redirect(new URL(target, siteOrigin() ?? req.url));
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
