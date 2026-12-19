"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { Bot, CalendarDays, CircleHelp, ClipboardList, Columns3, CreditCard, Gauge, Headphones, MessageSquare, Settings, TrendingUp, Users, Workflow } from "lucide-react";
import { childrenBySection,tools } from "./catalog";
import { useWorkspaceNavigation } from "./WorkspaceTools";
import { canOpenWorkspaceSettings, essentialNavigation, organizationPlan, segmentNavigation, workspacePath, type CommandModule } from "./command-catalog";

const groups=[["Plataforma",[0,1,2,3]],["Operações",[4,5,6]],["Workspace",[7,8]],["Suporte",[9,10]]] as const;
const icons=[Gauge,Bot,Columns3,Workflow,Headphones,TrendingUp,ClipboardList,CreditCard,Settings,MessageSquare,CircleHelp] as const;

function Menu({base,label,close,pathname}:{base:string;label:string;close?:()=>void;pathname:string}){
  const demo=base==="/demo";
  const workspace=useWorkspaceNavigation();
  const studio = !demo && workspace?.active.segment;
  if (studio) {
    const segmentIcons = [Gauge, CalendarDays, ClipboardList, Users, Settings] as const;
    return <nav aria-label={label} className="workspace-nav-group">{segmentNavigation[studio].map(([text,href],index)=>{
      if (href === "/app/settings/workspace" && !canOpenWorkspaceSettings(workspace?.active)) return null;
      const Icon = segmentIcons[index];
      const current = pathname === href.split("?",1)[0] || (href === "/app/settings/workspace" && pathname === "/app/settings");
      return <div key={href} className={current?"workspace-nav-active":undefined}>
        <Link prefetch={false} href={workspacePath(href,workspace?.active.id)} aria-current={current?"page":undefined} onClick={close}>
          <Icon size={16} aria-hidden="true"/>{text}
        </Link>
      </div>;
    })}</nav>;
  }
  if (!demo && organizationPlan(workspace?.active.plan)==="essential") {
    const essentialIcons=[Gauge,Columns3,ClipboardList,Bot,Settings] as const;
    return <nav aria-label={label} className="workspace-nav-group">{essentialNavigation.map(([text,href],index)=>{
      const Icon=essentialIcons[index];
      const exact=pathname===href || (href==="/app/settings/workspace"&&pathname==="/app/settings");
      const active=exact
        || (href==="/app/sales/opportunities"&&["/app/sales","/app/sales/leads","/app/sales/contacts","/app/sales/follow-ups","/app/sales/activities"].includes(pathname))
        || (href==="/app/sales/proposals"&&pathname==="/app/sales/documents")
        || (href==="/app/assistant"&&pathname.startsWith("/app/assistant/"));
      return <div key={href} className={active?"workspace-nav-active":undefined}>
        <Link prefetch={false} href={workspacePath(href,workspace?.active.id)} aria-current={exact?"page":undefined} onClick={close}><Icon size={16} aria-hidden="true"/>{text}</Link>
      </div>;
    })}</nav>;
  }
  function entry(index:number){
        const [text,section]=tools[index];
        if (workspace?.preferences.hidden.includes(section as CommandModule)) return null;
        const href=section?base+"/"+section:base;
        const Icon=icons[index], active=pathname===href || (Boolean(section)&&pathname.startsWith(href+"/"));
        const subsections=demo||section!=="support"?childrenBySection[section as keyof typeof childrenBySection]:undefined;
        return <div key={href} className={active?"workspace-nav-active":undefined}>
          <Link prefetch={false} href={workspacePath(href,workspace?.active.id)} aria-current={pathname===href?"page":undefined} onClick={close}><Icon size={16} aria-hidden="true"/>{text}</Link>
          {active && subsections && <ul className="workspace-subnav">{subsections.filter(([,route])=>base!=="/demo"||!["saved","contacts","follow-ups"].includes(route)).map(([name,route])=>{
            const child=href+"/"+route;
            return <li key={child}><Link prefetch={false} href={workspacePath(child,workspace?.active.id)} aria-current={pathname===child?"page":undefined} onClick={close}>{name}</Link></li>;
          })}</ul>}
        </div>;
  }
  const secondary=[5,7,8,9].map(index=>base+"/"+tools[index][1]);
  return <nav aria-label={label}>
    {demo?groups.map(([title,indexes])=><div className="workspace-nav-group" key={title}>
      <p>{title}</p>{indexes.map(entry)}
    </div>):<>
      <div className="workspace-nav-group">{[0,2,1,4,10].map(entry)}</div>
      <details className="workspace-nav-group workspace-more" open={secondary.some(href=>pathname===href||pathname.startsWith(href+"/"))||undefined}>
        <summary>Mais ferramentas</summary>
        {[5,7,8,9].map(entry)}
      </details>
    </>}
  </nav>;
}

export function WorkspaceNav({base}:{base:string}){
  const pathname=usePathname(), mobile=useRef<HTMLDetailsElement>(null);
  const workspace=useWorkspaceNavigation();
  const collapsed=!workspace?.active.segment&&organizationPlan(workspace?.active.plan)==="pro"&&workspace?.preferences.collapsed;
  const menuLabel=base==="/demo"?"Menu do workspace":"Menu do seu espaço";
  return <>
    <details open className="workspace-menu" data-collapsed={collapsed||undefined}><summary>{menuLabel}</summary><Menu base={base} label="Workspace" pathname={pathname}/></details>
    <details ref={mobile} className="workspace-mobile-menu" onKeyDown={event=>{
      if(event.key==="Escape"&&mobile.current?.open){mobile.current.open=false;mobile.current.querySelector("summary")?.focus();}
    }}>
      <summary>{menuLabel}</summary>
      <Menu base={base} label="Workspace móvel" pathname={pathname} close={()=>{if(mobile.current)mobile.current.open=false;}}/>
    </details>
  </>;
}
export function WorkspaceBreadcrumbs({base}:{base:string}){
  const [section,view]=usePathname().slice(base.length).split("/").filter(Boolean);
  const workspace=useWorkspaceNavigation();
  if(!section)return null;
  if (base === "/app" && workspace?.active.segment) {
    const path = base+"/"+[section,view].filter(Boolean).join("/");
    const label = segmentNavigation[workspace.active.segment].find(([,href])=>href.split("?",1)[0]===path)?.[0];
    return label?<nav aria-label="Caminho" className="workspace-breadcrumb">
      <Link prefetch={false} href={workspacePath(base,workspace.active.id)}>Hoje</Link><span aria-hidden="true">/</span><span aria-current="page">{label}</span>
    </nav>:null;
  }
  if (base==="/app" && organizationPlan(workspace?.active.plan)==="essential") {
    const path=base+"/"+[section,view].filter(Boolean).join("/");
    const extra:Record<string,string>={"/app/settings":"Minha Empresa","/app/sales":"Leads","/app/sales/leads":"Leads","/app/sales/contacts":"Contatos","/app/sales/documents":"Documentos","/app/sales/follow-ups":"Retornos","/app/sales/activities":"Histórico"};
    const label=essentialNavigation.find(([,href])=>href===path)?.[0] ?? extra[path]
      ?? (section==="support"?"Atendimento":section==="crm"?"Orçamentos":undefined);
    return label?<nav aria-label="Caminho" className="workspace-breadcrumb">
      <Link prefetch={false} href={workspacePath(base,workspace?.active.id)}>Hoje</Link><span aria-hidden="true">/</span><span aria-current="page">{label}</span>
    </nav>:null;
  }
  const label=tools.find(([,route])=>route===section)?.[0];
  if(!label)return null;
  const parts=childrenBySection[section as keyof typeof childrenBySection];
  const detail=parts?.find(([,route])=>route===view)?.[0]??"Detalhes";
  return <nav aria-label="Caminho" className="workspace-breadcrumb">
    <Link prefetch={false} href={workspacePath(base,workspace?.active.id)}>{base==="/demo"?"Visão geral":"Hoje"}</Link><span aria-hidden="true">/</span>
    {view?<><Link prefetch={false} href={workspacePath(base+"/"+section,workspace?.active.id)}>{label}</Link><span aria-hidden="true">/</span><span aria-current="page">{detail}</span></>:
    <span aria-current="page">{label}</span>}
  </nav>;
}
