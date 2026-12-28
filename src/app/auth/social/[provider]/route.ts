import { NextRequest, NextResponse } from "next/server";
import { authClient, setSessionPersistence } from "@/lib/auth";
import { authConfiguration } from "@/config/environment";
import { siteOrigin } from "@/config/site";
import { configuredSocialProviders } from "@/features/account/social";

const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };

export async function POST(request: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const origin = siteOrigin();
  if (!origin || request.headers.get("origin") !== origin) {
    return new NextResponse(null, { status: 403, headers });
  }

  const { provider } = await params;
  const allowed = configuredSocialProviders().find(option => option.id === provider);
  const auth = authConfiguration();
  const invalid = () => new NextResponse(null, { status: 503, headers });
  if (!allowed || !auth) return invalid();

  await setSessionPersistence(request.nextUrl.searchParams.get("remember") === "1");
  const client = await authClient();
  const { data, error } = await client.auth.signInWithOAuth({
    provider: allowed.id,
    options: {
      redirectTo: new URL("/auth/confirm?flow=oauth", origin).href,
      skipBrowserRedirect: true,
    },
  });
  if (error || !data.url) return invalid();
  const target = new URL(data.url);
  if (target.origin !== auth.provider || target.pathname !== "/auth/v1/authorize") return invalid();
  return NextResponse.json({ url: target.href }, { headers });
}
