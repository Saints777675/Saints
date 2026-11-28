"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, X } from "lucide-react";
import { Button, Checkbox, Field, IconButton, Status } from "./controls";

export function SampleDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [name,setName] = useState("");
  const [favorite,setFavorite] = useState(false);
  const [error,setError] = useState("");
  const [saving,setSaving] = useState(false);
  const [saved,setSaved] = useState("");
  useEffect(() => () => clearTimeout(timer.current), []);
  function reset() {
    clearTimeout(timer.current);
    setSaving(false); setError(""); setName(""); setFavorite(false);
  }
  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (!name.trim()) { setError("Informe um nome para a amostra."); field.current?.focus(); return; }
    setSaving(true);
    timer.current = setTimeout(() => {
      setSaved(`Amostra “${name.trim()}” salva${favorite ? " como favorita" : ""} nesta sessão.`);
      dialog.current?.close();
    }, 240);
  }
  return <div className="sample-panel">
    <div><Status>Amostra local</Status><h3>Diálogo de criação</h3><p>Experimente os campos, os estados e a confirmação de uma amostra.</p></div>
    <Button onClick={event => {event.currentTarget.focus(); reset(); dialog.current?.showModal();}}>Criar amostra <ArrowUpRight size={16}/></Button>
    <p role="status" className="result">{saved && <><Check size={16}/>{saved}</>}</p>
    <dialog ref={dialog} onClose={reset} aria-labelledby="sample-title">
      <form onSubmit={submit} noValidate><div className="dialog-heading"><h2 id="sample-title">Nova amostra</h2><IconButton label="Fechar diálogo" onClick={()=>dialog.current?.close()}><X size={18}/></IconButton></div>
      <Field ref={field} label="Nome da amostra" autoFocus maxLength={60} value={name} onChange={e=>{setName(e.target.value);setError("");}} help="Use até 60 caracteres." error={error} placeholder="Ex. Botão principal"/>
      <Checkbox checked={favorite} onChange={e=>setFavorite(e.target.checked)}>Marcar como favorita</Checkbox>
      <div className="dialog-actions"><Button variant="secondary" onClick={()=>dialog.current?.close()}>Cancelar</Button><Button type="submit" disabled={saving} aria-busy={saving}>{saving ? "Salvando…" : "Salvar amostra"}</Button></div></form>
    </dialog></div>;
}
