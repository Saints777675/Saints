"use client";

import { useRef, useState, type FormEvent } from "react";
import { QrCode } from "lucide-react";
import { Button, Field } from "@/components/ui/controls";
import { pixKey as pixKeySchema } from "./business-profile";

export function StudioPixSettings({
  organization,
  initialPixKey,
}: {
  organization: string;
  initialPixKey: string;
}) {
  const [value, setValue] = useState(initialPixKey);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setStatus("");

    const parsed = pixKeySchema.safeParse(value);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Informe uma chave Pix válida.");
      inputRef.current?.focus();
      return;
    }

    setBusy(true);
    try {
      const response = await fetch(`/api/v1/organizations/${organization}/studio-profile`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pixKey: parsed.data }),
      });
      const payload = (await response.json()) as {
        data?: { pixKey?: string };
        error?: { message?: string };
      };
      if (!response.ok || !payload.data) {
        setError(payload.error?.message ?? "Não foi possível salvar a chave Pix.");
        return;
      }
      const savedKey = payload.data.pixKey ?? parsed.data;
      setValue(savedKey);
      setStatus(savedKey ? "Chave Pix do sinal salva." : "Chave Pix do sinal removida.");
    } catch {
      setError("Não foi possível salvar a chave Pix. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="sa-card studio-pix-card" aria-labelledby="studio-pix-heading">
      <div className="studio-card-heading">
        <QrCode aria-hidden="true" size={20} />
        <div>
          <h2 id="studio-pix-heading">Chave Pix do sinal</h2>
          <p>
            Opcional. Quando preenchida, a chave aparece para cópia manual nos orçamentos aprovados deste estúdio, sem
            processamento automático de pagamento.
          </p>
        </div>
      </div>
      <form className="sa-form studio-pix-form" onSubmit={event => void save(event)}>
        <Field
          ref={inputRef}
          label="Chave Pix do sinal (opcional)"
          name="pixKey"
          help="CPF, CNPJ, e-mail, telefone com +55 ou chave aleatória. Deixe vazio para remover."
          maxLength={77}
          value={value}
          onChange={event => setValue(event.target.value)}
        />
        {status && <p role="status" className="studio-feedback">{status}</p>}
        {error && <p role="alert" className="studio-feedback">{error}</p>}
        <div className="sa-actions">
          <Button type="submit" disabled={busy}>
            {busy ? "Salvando…" : "Salvar chave Pix"}
          </Button>
        </div>
      </form>
    </section>
  );
}
