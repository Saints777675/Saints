import type { MetadataRoute } from "next";
import {canIndex,publicPaths,siteOrigin} from "@/config/site";

export const dynamic = "force-dynamic";

export default function sitemap():MetadataRoute.Sitemap{
 const origin=siteOrigin();
 return canIndex()?publicPaths.map(path=>({url:origin+path})):[];
}
