"use client";

import type { FormEvent } from "react";
import { Button } from "@/components/ui/controls";

type Props = {value: string; disabled: boolean; onChange: (value: string) => void; onSubmit: () => void};

export function SupportComposer({value, disabled, onChange, onSubmit}: Props) {
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!disabled && value.trim()) onSubmit();
  }

  return <form className="sa-form support-composer" onSubmit={send}>
    <label>Mensagem para o cliente
      <textarea value={value} onChange={event => onChange(event.target.value)} maxLength={1000} required disabled={disabled}/>
    </label>
    <Button type="submit" disabled={disabled || !value.trim()}>Enviar mensagem simulada</Button>
  </form>;
}
