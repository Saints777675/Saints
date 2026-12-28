"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/controls";
import { FollowUpControls } from "@/features/crm/FollowUpControls";
import { prepareFollowUpControls } from "@/features/crm/workflow-actions";

type Choice = { org: string; crm_id: string; id: string; title: string; workspace: string };

export function WorkspaceActions({ choices }: { choices: Choice[] }) {
  const [choice, setChoice] = useState("");
  const [state, action, pending] = useActionState(prepareFollowUpControls, {});
  const selected = state.controls;
  const key = selected && `${selected.org}:${selected.model}:${selected.id}`;
  return <>
    <p>Escolha um orçamento para concluir ou reagendar um retorno, registrar o resultado ou reabrir a negociação.</p>
    {choices.length ? <form className="sa-form" action={action}>
      <label>Orçamento para alterar<select name="opportunity" required value={choice} onChange={event => setChoice(event.target.value)}>
        <option value="" disabled>Selecione um pedido</option>
        {choices.map(item => <option key={`${item.org}:${item.id}`} value={`${item.org}:${item.crm_id}:${item.id}`}>{item.title} · {item.workspace}</option>)}
      </select></label>
      <Button type="submit" variant="secondary" disabled={pending}>{pending ? "Abrindo…" : "Revisar ações do orçamento"}</Button>
      {state.error && <p role="alert">{state.error}</p>}
    </form> : <p>Cadastre um pedido em Orçamentos para usar estas ações.</p>}
    {selected && key === choice && !pending && <section className="sa-card" aria-label="Ações do orçamento selecionado">
      <h3>{selected.title}</h3>
      <FollowUpControls key={selected.request} {...selected}/>
      <Link href={`/app/crm/${selected.model}?organization=${selected.org}&opportunity=${selected.id}#oportunidade-${selected.id}`} prefetch={false}>Abrir orçamento completo</Link>
    </section>}
    <div className="sa-actions"><Link className="button secondary" href="/app/crm">Orçamentos</Link><Link className="button secondary" href="/app/settings">Configurações</Link></div>
  </>;
}
