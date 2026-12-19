"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/controls";
import { whatsappHref } from "@/features/capture/contracts";

function customerWhatsApp(raw:string|null) {
  const value=raw?.trim()??"";
  const digits=value.replace(/\D/gu,"");
  if(value.startsWith("+") || /^55\d{10,11}$/u.test(digits)) return "+"+digits;
  return /^\d{10,11}$/u.test(digits)?"+55"+digits:undefined;
}

export function StudioQuoteShare({organization,id,version}:{organization:string;id:string;version:number}) {
  const router=useRouter();
  const [issued,setIssued]=useState<{url:string;phone:string|null}>();
  const [pending,setPending]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const field=useRef<HTMLInputElement>(null);

  async function share(mode:"whatsapp"|"copy") {
    setPending(true);setError("");setMessage("");
    try {
      let link=issued;
      if (!link) {
        const response=await fetch(`/api/v1/organizations/${organization}/commercial`,{method:"POST",
          headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"share_studio_quote",document:id,expected:version,channel:mode}),
        });
        const payload=await response.json();
        if (!response.ok) throw new Error(payload.error?.message??"Não foi possível compartilhar o orçamento.");
        link=payload.data as NonNullable<typeof issued>;
        setIssued(link);
        router.refresh();
      }
      if (mode==="whatsapp") {
        const number=customerWhatsApp(link.phone);
        const target=number&&whatsappHref(number,`Olá! Segue o orçamento do estúdio para sua revisão. Você pode aprovar ou recusar pelo link ${link.url}`);
        if (!target) throw new Error("O cliente está sem um WhatsApp válido. Copie o link ou atualize o contato no CRM.");
        window.location.assign(target);
        return;
      }
      try {await navigator.clipboard.writeText(link.url);setMessage("Link copiado. Orçamento marcado como enviado.");}
      catch {setMessage("Link pronto. Selecione o endereço abaixo para copiar.");requestAnimationFrame(()=>{field.current?.focus();field.current?.select();});}
    } catch(failure) {setError(failure instanceof Error?failure.message:"Não foi possível compartilhar o orçamento.");}
    finally {setPending(false);}
  }

  return <section className="quote-sheet" aria-labelledby="quote-share-heading">
    <h2 id="quote-share-heading">Compartilhar orçamento</h2>
    <p className="quote-secondary">O link permite decidir sem conta até o fim da validade. Ao compartilhar, esta versão fica registrada como enviada.</p>
    <div className="sa-actions">
      <Button disabled={pending} onClick={()=>void share("whatsapp")}>Compartilhar pelo WhatsApp do estúdio</Button>
      <Button disabled={pending} variant="secondary" onClick={()=>void share("copy")}>Copiar link</Button>
    </div>
    {issued&&<label className="quote-link-field">Link individual<input className="sa-input" ref={field} value={issued.url} readOnly onFocus={event=>event.currentTarget.select()}/></label>}
    {message&&<p role="status">{message}</p>}
    {error&&<p role="alert" className="quote-error">{error}</p>}
  </section>;
}
