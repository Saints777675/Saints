import type { NextConfig } from "next";
const config: NextConfig = {
  distDir: process.env.SAINTS_AUTH_TEST === "1" ? ".next-auth" : ".next",
  poweredByHeader: false,
  devIndicators: false,
  turbopack: { root: process.cwd() },
  async headers() {
    return [{source:"/:path*",headers:[
      {key:"X-Content-Type-Options",value:"nosniff"},
      {key:"Referrer-Policy",value:"strict-origin-when-cross-origin"},
      {key:"Content-Security-Policy",value:"frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'"},
      {key:"Permissions-Policy",value:"camera=(), microphone=(), geolocation=()"},
    ]},{
      source:"/auth/confirm",
      headers:[{key:"Referrer-Policy",value:"no-referrer"}],
    }];
  },
};
export default config;
