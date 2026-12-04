import Link from "next/link";
import "@/styles/workspace.css";
import { Signature } from "@/components/layout/Signature";
import { SignOutForm } from "@/features/account/SignOutForm";
import { WorkspaceNav,WorkspaceBreadcrumbs } from "./WorkspaceNav";
import { WorkspaceToolbar, WorkspaceTitle } from "./WorkspaceTools";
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
      <WorkspaceToolbar/>
      {displayName && <Link prefetch={false} href="/app/settings" title="Configurações de conta" aria-label="Configurações de conta" className="avatar">{Array.from(displayName.trim())[0]?.toUpperCase()}</Link>}
      <SignOutForm/>
    </div>}
   </header>
   <main id="workspace-content">{demo&&<p className="workspace-state">Demonstração · Dados fictícios</p>}{children}</main>
  </div>
 </div>;
}
