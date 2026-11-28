import { indexingAllowed, parseSiteOrigin } from "./environment";

export const publicPaths=["/","/platform","/solutions","/features","/how-it-works","/pricing","/help","/terms","/privacy","/cookies","/refund-policy","/acceptable-use","/security"] as const;
export const siteOrigin = () => parseSiteOrigin(process.env.SITE_URL);
export const canIndex = () => indexingAllowed();
