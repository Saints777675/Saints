import type { MetadataRoute } from "next";
import {canIndex,siteOrigin} from "@/config/site";
export default function robots():MetadataRoute.Robots{
 const origin=siteOrigin();
 return {rules:{userAgent:"*",allow:canIndex()?"/":undefined,disallow:canIndex()?["/app","/demo","/onboarding","/auth","/login","/register","/forgot-password","/reset-password","/verify-email","/design-system","/r"]:"/"},
 sitemap:canIndex()?origin+"/sitemap.xml":undefined};
}
