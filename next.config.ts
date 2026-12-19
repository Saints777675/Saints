import type { NextConfig } from "next";
const config: NextConfig = {
  distDir: process.env.SAINTS_AUTH_TEST === "1" ? ".next-auth" : ".next",
  poweredByHeader: false,
  devIndicators: false,
  experimental: { authInterrupts: true },
  turbopack: { root: process.cwd() },
  async headers() {
    const accountHeaders = [
      {key:"Cache-Control",value:"private, no-store"},
      {key:"Referrer-Policy",value:"no-referrer"},
    ];
    return [{source:"/:path*",headers:[
      ...(process.env.SITE_URL?.startsWith("https://") ? [{key:"Strict-Transport-Security",value:"max-age=31536000"}] : []),
      {key:"X-Content-Type-Options",value:"nosniff"},
      {key:"Referrer-Policy",value:"strict-origin-when-cross-origin"},
      {key:"Content-Security-Policy",value:"frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'"},
      {key:"Permissions-Policy",value:"camera=(), microphone=(), geolocation=()"},
    ]}, ...["/auth/:path*", "/login", "/register", "/forgot-password", "/reset-password", "/verify-email"]
      .map(source => ({source, headers: accountHeaders})), ...["/o/:path*","/api/v1/public/quotes/:path*"]
      .map(source=>({source,headers:[...accountHeaders,{key:"X-Robots-Tag",value:"noindex, nofollow, noarchive"}]}))];
  },
};
export default config;
