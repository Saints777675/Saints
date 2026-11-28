import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { WorkspaceFrame } from "@/features/workspace/Frame";
import { internalDemoEnabled } from "@/config/environment";

export const dynamic = "force-dynamic";

export default function Layout({children}:{children:ReactNode}){
  if (!internalDemoEnabled()) redirect("/login");
  return <WorkspaceFrame name="Estúdio de exemplo" demo>{children}</WorkspaceFrame>;
}
