"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/controls";
import { quickReplyKinds, supportReplyLimit, type QuickReplyAvailability, type QuickReplyKind, type QuickReplyResult } from "./support-contract";

const quickReplyLabels: Record<QuickReplyKind, string> = {
  pix:"Pix", location:"Localização", services:"Serviços e preços", scheduling:"Agendamento",
};
type Props = {
  value: string; disabled: boolean; onChange: (value: string) => void; onSubmit: () => void;
  availability: QuickReplyAvailability | null; profileHref: string;
  prepare: (kind: QuickReplyKind, length: number, signal: AbortSignal) => Promise<QuickReplyResult>;
};

export function SupportComposer({value, disabled, onChange, onSubmit, availability, profileHref, prepare}: Props) {
  const editor = useRef<HTMLTextAreaElement>(null);
  const request = useRef<AbortController | null>(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const [recentAvailability, setRecentAvailability] = useState<Partial<QuickReplyAvailability>>({});
  const helpId = useId();
  const busy = disabled || loading;
  const missing = availability ? quickReplyKinds.filter(kind => !(recentAvailability[kind] ?? availability[kind])) : [];
  useEffect(() => () => request.current?.abort(), []);

  async function insert(kind: QuickReplyKind) {
    if (disabled || request.current || !availability) return;
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setNotice("");
    try {
      const draft = value.trimEnd();
      const result = await prepare(kind, draft.length, controller.signal);
      if (controller.signal.aborted) return;
      if (result.status !== "unavailable") {
        setRecentAvailability(previous => ({...previous, [kind]:result.status !== "missing"}));
      }
      if (result.status === "missing") {
        setNotice(`Preencha ${quickReplyLabels[kind]} em Minha Empresa para usar este atalho.`);
      } else if (result.status === "too_long") {
        setNotice("O texto do atalho ultrapassa o limite do rascunho. Reduza o texto e tente de novo.");
      } else if (result.status === "ready") {
        onChange(draft ? draft + "\n\n" + result.text : result.text);
        setNotice("Texto inserido no rascunho. Revise antes de enviar.");
        editor.current?.focus();
      } else {
        setNotice("Não foi possível consultar os dados da empresa agora.");
      }
    } catch {
      if (!controller.signal.aborted) setNotice("Não foi possível inserir o atalho. Confira quem está com a conversa e tente de novo.");
    } finally {
      if (request.current === controller) {
        request.current = null;
        if (!controller.signal.aborted) setLoading(false);
      }
    }
  }

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!busy && !request.current && value.trim()) onSubmit();
  }

  return <form className="sa-form support-composer" onSubmit={send}>
    <label>Mensagem para o cliente
      <textarea ref={editor} value={value} onChange={event => onChange(event.target.value)} maxLength={supportReplyLimit}
        required disabled={disabled} readOnly={loading}/>
    </label>
    <div className="support-quick-replies">
      <div className="sa-actions" role="group" aria-label="Respostas rápidas" aria-describedby={helpId}>
        {quickReplyKinds.map(kind =>
          <Button key={kind} type="button" variant="secondary" disabled={busy || !availability}
            onClick={() => void insert(kind)}>{quickReplyLabels[kind]}</Button>,
        )}
      </div>
      <p id={helpId}>
        {availability
          ? missing.length > 0 && <>Para usar os atalhos de {missing.map(kind => quickReplyLabels[kind]).join(", ")}, preencha os campos em <Link href={profileHref}>Minha Empresa</Link>.</>
          : "Os atalhos estão indisponíveis neste ambiente."}
      </p>
      {notice && <p role="status">{notice}</p>}
    </div>
    <Button type="submit" disabled={busy || !value.trim()}>Enviar mensagem simulada</Button>
  </form>;
}
