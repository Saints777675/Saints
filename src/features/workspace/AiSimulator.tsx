"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/controls";

type Turn = { id:number; message:string; answer?:string };
type SimulatorResponse = { data?:{answer?:unknown}; error?:{message?:unknown} };
const messageLimit = 1000;
const unavailableMessage = "Não foi possível testar a IA agora. Tente novamente.";

export function AiSimulator({organization,configured}:{organization:string;configured:boolean}) {
  const heading = useId();
  const input = useId();
  const help = useId();
  const editor = useRef<HTMLTextAreaElement>(null);
  const request = useRef<AbortController|null>(null);
  const nextId = useRef(0);
  const [draft,setDraft] = useState("");
  const [turns,setTurns] = useState<Turn[]>([]);
  const [error,setError] = useState("");
  const [pending,setPending] = useState(false);
  const canSend = configured && !pending && Boolean(draft.trim());

  useEffect(()=>()=>request.current?.abort(),[]);

  async function send(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = draft.trim();
    if (!configured || request.current || !message || message.length > messageLimit) return;

    const controller = new AbortController();
    const id = ++nextId.current;
    request.current = controller;
    setDraft("");
    setError("");
    setPending(true);
    setTurns(history=>[...history,{id,message}]);
    editor.current?.focus();

    try {
      const response = await fetch(`/api/v1/organizations/${organization}/ai-simulator`,{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({message}),
        signal:AbortSignal.any([controller.signal,AbortSignal.timeout(65_000)]),
      });
      const payload:SimulatorResponse = await response.json();
      if (controller.signal.aborted) return;
      const answer = payload.data?.answer;
      if (!response.ok || typeof answer!=="string" || !answer.trim()) {
        const detail = payload.error?.message;
        throw new Error(typeof detail==="string" && detail ? detail : unavailableMessage);
      }
      setTurns(history=>history.map(turn=>turn.id===id?{...turn,answer}:turn));
    } catch (failure) {
      if (controller.signal.aborted) return;
      setTurns(history=>history.filter(turn=>turn.id!==id));
      setDraft(current=>current || message);
      setError(failure instanceof Error && failure.name==="Error" ? failure.message : unavailableMessage);
    } finally {
      if (request.current===controller) {
        request.current = null;
        if (!controller.signal.aborted) setPending(false);
      }
    }
  }

  function clear() {
    request.current?.abort();
    request.current = null;
    setDraft("");
    setTurns([]);
    setPending(false);
    setError("");
    editor.current?.focus();
  }

  return <section className="sa-card ai-simulator" aria-labelledby={heading}>
    <div className="ai-simulator-heading">
      <h2 id={heading}>Testar minha IA</h2>
      <span>Simulação</span>
    </div>
    <p>Veja o que a IA diria a um cliente usando os dados salvos da empresa. As respostas ficam nesta conversa de teste.</p>
    <div role="log" aria-label="Conversa de teste">
      {turns.length>0 ? <ol className="ai-simulator-turns">
        {turns.map(({id,message,answer})=><li key={id}>
          <p><strong>Você</strong><span>{message}</span></p>
          {answer&&<p><strong>Saints IA</strong><span>{answer}</span></p>}
        </li>)}
      </ol> : <p className="ai-simulator-empty">{configured
        ? "Faça uma pergunta sobre preços, horários ou formas de pagamento."
        : "Salve os dados da empresa para começar a simulação."}</p>}
    </div>
    <form className="sa-form" onSubmit={send}>
      <label htmlFor={input}>Pergunta de teste</label>
      <textarea
        ref={editor} id={input} name="message" rows={2} required maxLength={messageLimit}
        value={draft} disabled={!configured} aria-describedby={help}
        onChange={event=>setDraft(event.target.value)}
        onKeyDown={event=>{
          if (event.key!=="Enter" || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return;
          event.preventDefault();
          if (canSend && !event.repeat) event.currentTarget.form?.requestSubmit();
        }}
      />
      <p id={help} className="ai-simulator-note">A pergunta e o contexto comercial vão para um serviço externo de IA. Use exemplos sem dados pessoais. Enter envia e Shift+Enter quebra a linha.</p>
      <div className="sa-actions">
        <Button type="submit" disabled={!canSend}>{pending?"Enviando…":"Enviar pergunta"}</Button>
        <Button variant="secondary" onClick={clear} disabled={!pending && !turns.length && !draft && !error}>Limpar conversa</Button>
      </div>
      {pending&&<p role="status">Preparando a resposta de teste…</p>}
      {error&&<p className="error" role="alert">{error}</p>}
    </form>
  </section>;
}
