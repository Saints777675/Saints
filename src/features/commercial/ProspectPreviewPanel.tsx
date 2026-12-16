"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button, Checkbox, Field } from "@/components/ui/controls";
import { displayDate } from "@/features/crm/follow-ups";
import {
  prospectFields, prospectPreview as previewSchema, prospectPreviewUrl, prospectSources, prospectValues,
  type ProspectCommand, type ProspectPreview, type ProspectValues,
} from "./prospect-preview";

function ReviewForm({ draft, busy, onReview }: {
  draft: ProspectPreview; busy: boolean; onReview: (values: ProspectValues) => void;
}) {
  const [values, setValues] = useState<ProspectValues>(draft);
  const [confirmed, setConfirmed] = useState(false);
  const prefix = useId();
  return <form className="sa-form" onSubmit={(event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (confirmed && !busy) {
      const { business_name, services, address, hours } = values;
      onReview(prospectValues.parse({ business_name, services, address, hours }));
    }
  }}>
    {prospectFields.map(({ key, label, max }) => {
      const id = prefix + key;
      const filled = values[key].trim();
      const origin = !filled ? "Não encontrado"
        : filled === draft[key] && draft.sourced_fields.includes(key) ? "Fonte simulada" : "Digitado";
      return <div key={key} className="field">
        <label htmlFor={id}>{label}</label>
        <textarea id={id} aria-describedby={id + "-origin"} rows={key === "services" ? 3 : 2}
          data-preview-focus={key === "business_name" ? "company" : undefined}
          maxLength={max} value={values[key]} disabled={busy}
          onChange={event => {
            setValues({ ...values, [key]: event.currentTarget.value });
            setConfirmed(false);
          }}/>
        <small id={id + "-origin"}>{origin}</small>
      </div>;
    })}
    <p>Use informações comerciais publicadas pela empresa ou autorizadas para esta demonstração.</p>
    <Checkbox checked={confirmed} onChange={event => setConfirmed(event.currentTarget.checked)} disabled={busy}>
      Revisei os dados da empresa para esta demonstração.
    </Checkbox>
    <Button type="submit" disabled={busy || !confirmed || !prospectFields.some(({ key }) => values[key].trim())}>Confirmar revisão</Button>
  </form>;
}

type Props = { organization: string; lead: string; writable: boolean; archived: boolean; evidenceSource?: string; evidenceDate?: string | null };

export function ProspectPreviewPanel({ organization, lead, writable, archived, evidenceSource, evidenceDate }: Props) {
  const [preview, setPreview] = useState<ProspectPreview | null>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [link, setLink] = useState("");
  const panel = useRef<HTMLDetailsElement>(null);
  const nextFocus = useRef<"company" | "open" | "confirm" | "delete" | "link" | "summary" | "pilot" | null>(null);
  const endpoint = `/api/v1/organizations/${organization}/commercial/prospect-preview`;

  useEffect(() => {
    if (busy || !nextFocus.current) return;
    panel.current?.querySelector<HTMLElement>(`[data-preview-focus="${nextFocus.current}"]`)?.focus();
    nextFocus.current = null;
  }, [busy, preview, confirmDelete]);

  async function perform(command: ProspectCommand, success = "") {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(command), cache: "no-store",
      });
      const payload = await response.json() as { data: unknown; error?: { code: string; message: string } };
      if (!response.ok) {
        if (command.action === "create" && payload.error?.code === "invalid") {
          throw new Error("Use um link HTTPS de perfil do Instagram ou de local no Google Maps.");
        }
        if (response.status === 409 && command.action === "create") {
          throw new Error("Já existe uma prévia para este lead. Atualize o painel para abrir o registro.");
        }
        throw new Error(payload.error?.message ?? "A prévia está indisponível. Tente novamente.");
      }
      setPreview(previewSchema.nullable().parse(payload.data));
      if (command.action === "create") nextFocus.current = "company";
      if (command.action === "review") nextFocus.current = "open";
      if (command.action === "pilot") nextFocus.current = "pilot";
      if (command.action === "delete") {
        setLink("");
        nextFocus.current = archived ? "summary" : "link";
      }
      setConfirmDelete(false);
      setMessage(success);
    } catch (failure) {
      if (command.action === "create") nextFocus.current = "link";
      if (command.action === "review") nextFocus.current = "company";
      if (command.action === "delete") nextFocus.current = "confirm";
      if (command.action === "pilot") nextFocus.current = "pilot";
      setError(failure instanceof Error && !(failure instanceof SyntaxError) && failure.name !== "ZodError"
        ? failure.message : "A prévia está indisponível. Tente novamente.");
    } finally { setBusy(false); }
  }

  return <details ref={panel} className="sa-card commercial-prospect-preview" onToggle={event => {
    if (event.currentTarget.open && preview === undefined && !busy) void perform({ action: "read", lead });
  }}>
    <summary data-preview-focus="summary">{writable && !archived ? "Criar prévia da empresa" : "Prévia da empresa"}</summary>
    {busy && preview === undefined && <p role="status">Carregando prévia…</p>}
    {error && <div>
      <p role="alert">{error}</p>
      <Button variant="secondary" disabled={busy} onClick={() => void perform({ action: "read", lead })}>Atualizar painel</Button>
    </div>}
    {message && <p role="status">{message}</p>}
    {preview === null && (writable && !archived ? <form className="sa-form" onSubmit={event => {
      event.preventDefault();
      if (link.trim()) void perform({ action: "create", lead, link: link.trim() }, "Rascunho criado.");
    }}>
      <Field label="Link do Instagram ou Google Maps" help="Cole o link do perfil ou do local da empresa."
        type="url" inputMode="url" required maxLength={1200} disabled={busy} value={link}
        data-preview-focus="link" onChange={event => setLink(event.currentTarget.value)}/>
      <Button type="submit" disabled={busy}>Criar rascunho</Button>
    </form> : <p>Não há uma prévia revisada para este lead.</p>)}
    {preview && <>
      <p><strong>{preview.status === "draft" ? "Rascunho" : "Revisada"}</strong> · {prospectSources[preview.source]}</p>
      <p>{preview.consulted_on ? "Consulta em " + displayDate(preview.consulted_on) : "Sem consulta automática"}</p>
      {preview.status === "draft" && (preview.import_state === "simulated"
        ? <p>Os dados da consulta são fictícios e vieram do simulador.</p>
        : <p>{preview.import_state === "unavailable" ? "A importação está indisponível. " : "A importação está desativada. "}Preencha os campos manualmente.</p>)}
      {evidenceSource && <p className="commercial-note">Evidência no cadastro do lead · {evidenceSource}{evidenceDate ? " · " + displayDate(evidenceDate) : ""}</p>}
      {preview.status === "draft" && writable && <ReviewForm key={preview.id} draft={preview} busy={busy}
        onReview={values => void perform({ action: "review", lead, id: preview.id, values }, "Prévia revisada.")}/>}
      {preview.status === "reviewed" && <>
        <div className="sa-actions">
          <Link className="button secondary" href={prospectPreviewUrl(organization, lead)} prefetch={false}
            data-preview-focus="open">Abrir prévia privada</Link>
        </div>
        <p>Preparo em {preview.preparation_seconds} s · {preview.mode === "imported" ? "Com dados importados" : "Manual"}</p>
        {writable ? <Checkbox checked={preview.advanced_to_pilot} disabled={busy} data-preview-focus="pilot"
          onChange={event => void perform({ action: "pilot", lead, id: preview.id, advanced: event.currentTarget.checked }, "Acompanhamento salvo.")}>
          Demonstração avançou para um piloto
        </Checkbox> : <p>{preview.advanced_to_pilot ? "Avançou para um piloto" : "Piloto ainda não registrado"}</p>}
      </>}
      {writable && <div className="sa-actions">{confirmDelete ? <>
        <p>A exclusão remove a prévia e os dados importados para ela.</p>
        <Button variant="secondary" disabled={busy} data-preview-focus="confirm"
          onClick={() => void perform({ action: "delete", lead, id: preview.id }, "Prévia excluída.")}>Confirmar exclusão</Button>
        <Button variant="secondary" disabled={busy} onClick={() => {
          nextFocus.current = "delete";
          setConfirmDelete(false);
        }}>Cancelar</Button>
      </> : <Button variant="secondary" disabled={busy} data-preview-focus="delete" onClick={() => {
        nextFocus.current = "confirm";
        setConfirmDelete(true);
      }}>Excluir prévia</Button>}</div>}
    </>}
  </details>;
}
