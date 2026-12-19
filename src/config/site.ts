import { indexingAllowed, parseSiteOrigin } from "./environment";

export const publicPaths=["/","/terms","/privacy","/cookies","/refund-policy","/acceptable-use","/security"] as const;
export const siteOrigin = () => parseSiteOrigin(process.env.SITE_URL);
export const canIndex = () => indexingAllowed();
