import { demoModeEnabled, indexingAllowed, parseSiteOrigin } from "./environment";
import { automotiveSegment } from "./segments";

export const publicPaths=["/",automotiveSegment.href,"/terms","/privacy","/cookies","/refund-policy","/acceptable-use","/security"] as const;
export const siteOrigin = () => parseSiteOrigin(process.env.SITE_URL);
export const canIndex = () => indexingAllowed();
export const isDemoMode = () => demoModeEnabled();
