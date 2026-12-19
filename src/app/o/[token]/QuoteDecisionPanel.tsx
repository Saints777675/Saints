"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/controls";
import { studioQuoteLabels, type PublicStudioQuote } from "@/features/commercial/studio-quote-contract";

const explanations = {
  approved:"Sua aprovação foi registrada.",declined:"Sua recusa foi registrada.",
  expired:"A validade terminou. Fale com o estúdio para solicitar um orçamento atualizado.",
};

export function QuoteDecisionPanel({token,initial}:{token:string;initial:PublicStudioQuote["status"]}) {
  const router = useRouter();
  const [decision,setDecision] = useState<"approved"|"declined">();
  const [pending,setPending] = useState(false);
  const [error,setError] = useState("");
  const result = useRef<HTMLParagraphElement>(null);
  const status = decision??initial;
  useEffect(()=>{if(error||decision) result.current?.focus();},[error,decision]);

  async function decide(choice:"approved"|"declined") {
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/v1/public/quotes/${token}/decision`,{
        method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({decision:choice}),
      });
      const payload = await response.json();
      if (!response.ok) {
        if (response.status===409||response.status===410) router.refresh();
        throw new Error(payload.error?.message??"Não foi possível registrar sua decisão. Tente novamente.");
      }
      setDecision(payload.data.status);
    } catch (failure) {
      setError(failure instanceof Error?failure.message:"Não foi possível registrar sua decisão. Tente novamente.");
    } finally {setPending(false);}
  }

  return <section className="public-quote-decision" aria-label="Decisão sobre o orçamento" aria-busy={pending}>
    {status==="sent"?<div className="public-quote-actions">
      <Button disabled={pending} onClick={()=>void decide("approved")}>Aprovar orçamento</Button>
      <Button disabled={pending} variant="secondary" onClick={()=>void decide("declined")}>Recusar orçamento</Button>
    </div>:<div className="quote-result">
      <strong>{studioQuoteLabels[status]}</strong>
      <p ref={error?undefined:result} tabIndex={-1} role="status">{explanations[status]}</p>
    </div>}
    {error&&<p ref={result} tabIndex={-1} role="alert" className="quote-error">{error}</p>}
  </section>;
}
