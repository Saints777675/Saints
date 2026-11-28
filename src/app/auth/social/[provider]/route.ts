import { NextRequest,NextResponse } from "next/server";
import { authClient,authEnabled } from "@/lib/auth";
import { siteOrigin } from "@/config/site";
import { configuredSocialProviders } from "@/features/account/social";

export async function GET(request:NextRequest,{params}:{params:Promise<{provider:string}>}){
  const {provider}=await params;
  const origin=siteOrigin();
  const allowed=configuredSocialProviders().find(option=>option.id===provider);
  let target=new URL("/login?invalid=1",origin??request.url);
  if(origin&&allowed&&authEnabled()){
    const client=await authClient();
    const {data,error}=await client.auth.signInWithOAuth({provider:allowed.id,options:{
      redirectTo:new URL("/auth/confirm?flow=oauth",origin).href,skipBrowserRedirect:true,
    }});
    if(!error&&data.url)target=new URL(data.url);
  }
  const response=NextResponse.redirect(target);
  response.headers.set("Cache-Control","private, no-store");
  response.headers.set("Referrer-Policy","no-referrer");
  return response;
}
