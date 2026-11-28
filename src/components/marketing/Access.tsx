"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useId, useRef, useState, type ReactNode } from "react";
import { ArrowRight, X } from "lucide-react";
import { Button, IconButton } from "@/components/ui/controls";

const notices = {
  signup: ["Começar gratuitamente", "O cadastro está em preparação. Você já pode explorar a demonstração sem criar uma conta."],
  signin: ["Entrar na Saints", "O acesso a contas está em preparação. A demonstração está aberta para você conhecer a plataforma."],
  contact: ["Contato", "O canal oficial de contato será divulgado aqui quando estiver disponível."],
  status: ["Status dos recursos", "A prévia de CRM, automações e Saints AI está disponível nesta página. Contas, contratação e operações com dados reais estão em preparação."],
} as const;
type Notice = keyof typeof notices;
const OpenNotice = createContext<(notice: Notice) => void>(() => {});
export function NoticeButton({notice, children, className}: {notice:Notice; children:ReactNode; className?:string}) {
  const open = useContext(OpenNotice);
  return <button type="button" className={className} onClick={event=>{event.currentTarget.focus();open(notice);}}>{children}</button>;
}
export function AccessProvider({children,enabled=false}: {children:ReactNode;enabled?:boolean}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [notice,setNotice] = useState<Notice>("signup");
  const title = useId();
  const isAccess = notice === "signup" || notice === "signin";
  const pathname = usePathname();
  return <OpenNotice.Provider value={value=>{setNotice(value);dialog.current?.showModal();}}>
    {children}
    <dialog className="notice" ref={dialog} aria-labelledby={title}>
      <div className="dialog-heading"><h2 id={title}>{notices[notice][0]}</h2><IconButton label="Fechar" onClick={()=>dialog.current?.close()}><X size={17}/></IconButton></div>
      <p>{enabled&&isAccess?"Continue com sua conta ou explore o workspace demonstrativo.":notices[notice][1]}</p>
      {isAccess && <div className="sa-links"><Link prefetch={false} href={notice==="signup"?"/register":"/login"}>{notice==="signup"?"Abrir cadastro":"Abrir login"}</Link></div>}
      {isAccess ? (pathname === "/" ? <a className="button primary" href="#plataforma" onClick={()=>{dialog.current?.close();document.getElementById("plataforma")?.focus();}}>Explorar demonstração <ArrowRight size={15}/></a> :
        <Link prefetch={false} className="button primary" href="/demo">Explorar demonstração <ArrowRight size={15}/></Link>) :
      <Button variant="secondary" onClick={()=>dialog.current?.close()}>Entendi</Button>}
    </dialog>
  </OpenNotice.Provider>;
}
