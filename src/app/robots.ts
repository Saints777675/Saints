import type { MetadataRoute } from "next";
import { canIndex, siteOrigin } from "@/config/site";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const origin = siteOrigin();
  // Public capture pages remain crawlable where indexing is enabled so crawlers can read their noindex header.
  return {
    rules: {
      userAgent: "*",
      allow: canIndex() ? "/" : undefined,
      disallow: canIndex()
        ? [
            "/app",
            "/demo",
            "/onboarding",
            "/auth",
            "/login",
            "/register",
            "/forgot-password",
            "/reset-password",
            "/verify-email",
            "/convite",
            "/design-system",
            "/api/v1/capture",
            "/r",
          ]
        : "/",
    },
    sitemap: canIndex() ? origin + "/sitemap.xml" : undefined,
  };
}
