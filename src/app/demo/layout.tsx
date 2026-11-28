import type { ReactNode } from "react";
import { WorkspaceFrame } from "@/features/workspace/Frame";
export default function Layout({children}:{children:ReactNode}){
 return <WorkspaceFrame name="Estúdio de exemplo" demo>{children}</WorkspaceFrame>;
}
