"use client";
import {useEffect,useRef,useState} from "react";
import { Button,Checkbox } from "@/components/ui/controls";
const key="saints-consent-v1";
type Preferences={analytics:boolean;marketing:boolean};
const denied={analytics:false,marketing:false};
export function CookieControls({banner=false}:{banner?:boolean}){
 const [show,setShow]=useState(false),[current,setCurrent]=useState<Preferences>(denied),[draft,setDraft]=useState<Preferences>(denied);
 const [modified,setModified]=useState(false);
 const [ready,setReady]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{
  const sync=()=>{
   try{
    const raw=localStorage.getItem(key), parsed=raw&&JSON.parse(raw);
    const valid=parsed && typeof parsed.analytics==="boolean" && typeof parsed.marketing==="boolean";
    setShow(!valid);
    setCurrent(valid?parsed:denied);
   }catch{setShow(true);}
   setReady(true);
  };
  const init=window.setTimeout(sync,0);
  window.addEventListener("saints-consent",sync);
  return ()=>{window.clearTimeout(init);window.removeEventListener("saints-consent",sync);};
 },[]);
 function save(next:Preferences){
  try{localStorage.setItem(key,JSON.stringify(next));window.dispatchEvent(new Event("saints-consent"));}catch{/* This page still honors the local choice. */}
  setCurrent(next);setShow(false);setModified(true);dialog.current?.close();
 }
 return <>
 {banner?(show&&<aside className="cookie-banner" aria-label="Preferências de cookies"><span>Preferências de cookies</span><p>Usamos armazenamento essencial para lembrar suas escolhas.</p><div className="sa-row">
 <Button variant="secondary" onClick={()=>save(denied)}>Rejeitar opcionais</Button><Button variant="secondary" onClick={()=>save({analytics:true,marketing:true})}>Aceitar opcionais</Button>
 <Button variant="secondary" onClick={()=>{setDraft(current);dialog.current?.showModal();}}>Personalizar</Button></div></aside>):
 <div className="sa-row"><Button variant="secondary" disabled={!ready} onClick={event=>{event.currentTarget.focus();setDraft(current);dialog.current?.showModal();}}>Gerenciar cookies</Button>{modified&&<p role="status">Preferências salvas neste navegador.</p>}</div>}
 <dialog ref={dialog} aria-label="Personalizar preferências">
  <h2>Preferências de cookies</h2><p>Esta versão usa armazenamento essencial. As escolhas opcionais serão respeitadas se essas categorias forem oferecidas.</p>
  <Checkbox checked={draft.analytics} onChange={e=>setDraft({...draft,analytics:e.target.checked})}>Medição de uso</Checkbox>
  <Checkbox checked={draft.marketing} onChange={e=>setDraft({...draft,marketing:e.target.checked})}>Marketing</Checkbox>
  <div className="sa-row"><Button onClick={()=>save(draft)}>Salvar preferências</Button><Button variant="secondary" onClick={()=>save(denied)}>Revogar opcionais</Button><Button variant="secondary" onClick={()=>dialog.current?.close()}>Fechar</Button></div>
 </dialog></>;
}
