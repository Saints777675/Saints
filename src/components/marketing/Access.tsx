"use client";
import { createContext, useContext, useId, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button, IconButton } from "@/components/ui/controls";

const notices = {
  contact: ["Contato", "O canal oficial de contato será divulgado aqui quando estiver disponível."],
  status: ["Status dos recursos", "Entre na sua conta para abrir o workspace. A contratação e a cobrança estão em preparação."],
} as const;
type Notice = keyof typeof notices;
const OpenNotice = createContext<(notice: Notice) => void>(() => {});
export function NoticeButton({notice, children, className}: {notice:Notice; children:ReactNode; className?:string}) {
  const open = useContext(OpenNotice);
  return <button type="button" className={className} onClick={event=>{event.currentTarget.focus();open(notice);}}>{children}</button>;
}
export function AccessProvider({children}: {children:ReactNode}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [notice,setNotice] = useState<Notice>("status");
  const title = useId();
  return <OpenNotice.Provider value={value=>{setNotice(value);dialog.current?.showModal();}}>
    {children}
    <dialog className="notice" ref={dialog} aria-labelledby={title}>
      <div className="dialog-heading"><h2 id={title}>{notices[notice][0]}</h2><IconButton label="Fechar" onClick={()=>dialog.current?.close()}><X size={17}/></IconButton></div>
      <p>{notices[notice][1]}</p>
      <Button variant="secondary" onClick={()=>dialog.current?.close()}>Entendi</Button>
    </dialog>
  </OpenNotice.Provider>;
}
