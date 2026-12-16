import Link from "next/link";
import "@/styles/workspace.css";
import { Signature } from "@/components/layout/Signature";
import { SignOutForm } from "@/features/account/SignOutForm";
import { WorkspaceNav,WorkspaceBreadcrumbs } from "./WorkspaceNav";
<<<<<<< HEAD
import { WorkspaceToolbar, WorkspaceTitle, WorkspaceAccountLink, WorkspaceConnection, WorkspaceSignOut } from "./WorkspaceTools";
=======
import { WorkspaceToolbar, WorkspaceTitle, WorkspaceAccountLink, WorkspaceSignOut } from "./WorkspaceTools";
>>>>>>> 71727aca6a0933c66e0afa33964c0a2e57b3e398
import type {ReactNode} from "react";

export function WorkspaceFrame({children,demo,name,displayName}:{children:ReactNode;demo:boolean;name:string;displayName?:string}){
 const base=demo?"/demo":"/app";
 return <div className="workspace">
  <a className="skip" href="#workspace-content">Ir para o conteúdo</a>
  <aside>
    <Link prefetch={false} href="/" aria-label="Saints, início"><Signature/></Link>
    <WorkspaceNav base={base}/>
  </aside>
  <div className="workspace-body">
   <header>
   <div className={demo?"workspace-heading":"workspace-heading workspace-heading-private"}><span>{demo?"Workspace":"Seu espaço"}</span><WorkspaceTitle fallback={name}/><WorkspaceBreadcrumbs base={base}/></div>
    {!demo && <div className="workspace-account">
      <WorkspaceConnection/>
      <WorkspaceToolbar/>
      {displayName && <WorkspaceAccountLink displayName={displayName}/>}
      <WorkspaceSignOut><SignOutForm/></WorkspaceSignOut>
    </div>}
   </header>
   <main id="workspace-content">{demo&&<p className="workspace-state">Demonstração · Dados fictícios</p>}{children}</main>
  </div>
 </div>;
}
