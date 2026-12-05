"use client";

import Link from "next/link";
import { useActionState, useId } from "react";
import { Button } from "@/components/ui/controls";
import { requestCommercialTool, type CommercialToolTarget } from "./commercial-tool-actions";

const leadActions = [["lead", "Resumir lead"], ["qualify", "Ajudar a qualificar"]] as const;
const dealActions = [["summarize", "Resumir negociação"], ["follow_up", "Sugerir retorno"]] as const;

export function CommercialAssistantTools({ canWrite = false, ...target }: CommercialToolTarget & { canWrite?: boolean }) {
  const id = useId();
  const [state, action, pending] = useActionState(requestCommercialTool.bind(null, target), {});
  const choices: ReadonlyArray<readonly [string, string]> = [
    ...(target.contactId ? [["customer", "Resumir cadastro"]] as const : []),
    ...(target.leadId ? leadActions : []),
    ...(target.leadId && canWrite ? [["propose_record", "Sugerir negociação"]] as const : []),
    ...(target.crmId && target.opportunityId ? dealActions : []),
    ...(target.crmId && target.opportunityId && canWrite ? [["prepare_proposal", "Preparar proposta"]] as const : []),
  ];
  if (!choices.length) return null;

  return <details className="sa-card">
    <summary>Assistência comercial</summary>
    <form className="sa-form" action={action}>
      <label htmlFor={id}>O que você precisa fazer?</label>
      <select id={id} name="tool" className="sa-input">{choices.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
      <Button variant="secondary" type="submit" disabled={pending}>{pending ? "Consultando…" : "Consultar"}</Button>
    </form>
    {state.error && <p role="alert">{state.error}</p>}
    {state.result && !pending && <div role="status">
      <h3>{state.result.title}</h3>
      <ul className="sa-list">{state.result.lines.map((line, index) => <li key={index}>{line}</li>)}</ul>
      {state.result.href && <Link href={state.result.href} prefetch={false}>Abrir editor de proposta</Link>}
    </div>}
  </details>;
}
