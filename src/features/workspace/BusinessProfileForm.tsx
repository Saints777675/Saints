"use client";

import { useActionState, useState, type ChangeEvent } from "react";
import { Button, Checkbox, Field } from "@/components/ui/controls";
import type { ReviewedProspect } from "@/server/modules/organizations/capture";
import { saveBusinessProfile } from "./business-profile-action";
import type { BusinessProfile } from "./business-profile";

export function BusinessProfileForm({
  organization,
  profile,
  editable,
  available,
  shortcutsAvailable,
  captureAvailable = false,
  reviewsAvailable = false,
  prospects = [],
}: {
  organization: string;
  profile: BusinessProfile;
  editable: boolean;
  available: boolean;
  shortcutsAvailable: boolean;
  captureAvailable?: boolean;
  reviewsAvailable?: boolean;
  prospects?: ReviewedProspect[];
}) {
  const [message, action, pending] = useActionState(saveBusinessProfile.bind(null, organization), "");
  const [draft, setDraft] = useState(profile);
  const [choice, setChoice] = useState("");
  const [imported, setImported] = useState(false);

  const fieldsOverLimit = [
    draft.business_name.length > 100 ? "nome do negócio" : "",
    draft.hours.length > 300 ? "horário de atendimento" : "",
    draft.services.length > 2000 ? "serviços e preços" : "",
    draft.location.length > 300 ? "endereço ou localização" : "",
  ].filter(Boolean);

  function field(
    name:
      | "business_name"
      | "hours"
      | "services"
      | "payment"
      | "pix_key"
      | "location"
      | "scheduling"
      | "whatsapp_number"
      | "whatsapp_message"
      | "google_review_url",
  ) {
    return {
      name,
      value: draft[name],
      readOnly: !editable,
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const value = event.currentTarget.value;
        setDraft(previous => ({ ...previous, [name]: value }));
      },
    };
  }

  return (
    <form className="sa-form" action={action}>
      {editable && prospects.length > 0 && (
        <fieldset className="reviews-settings-fieldset">
          <legend>Prévia revisada do prospect</legend>
          <label>
            Selecione a prévia
            <select value={choice} onChange={event => setChoice(event.currentTarget.value)}>
              <option value="">Selecione</option>
              {prospects.map((item, index) => (
                <option value={item.id} key={item.id}>
                  {item.business_name || "Prévia revisada " + (index + 1)}
                </option>
              ))}
            </select>
          </label>
          <Button
            variant="secondary"
            disabled={!choice || pending}
            onClick={() => {
              const selected = prospects.find(item => item.id === choice);
              if (!selected) return;
              setDraft(values => ({
                ...values,
                business_name: selected.business_name || values.business_name,
                hours: selected.hours || values.hours,
                services: selected.services || values.services,
                location: selected.location || values.location,
              }));
              setImported(true);
            }}
          >
            Importar da prévia do prospect
          </Button>
          {imported && (
            <p role="status">
              {fieldsOverLimit.length > 0
                ? "Antes de salvar, reduza o texto de " + fieldsOverLimit.join(", ") + "."
                : "Dados copiados para o formulário. Revise e salve para continuar."}
            </p>
          )}
        </fieldset>
      )}
      <Field {...field("business_name")} label="Nome do negócio" help="" maxLength={100} minLength={2} required />
      <label>
        Horário de atendimento
        <textarea {...field("hours")} maxLength={300} rows={2} />
      </label>
      <label>
        Serviços e preços
        <textarea {...field("services")} maxLength={2000} rows={3} />
      </label>
      {(shortcutsAvailable || captureAvailable) && (
        <Field
          {...field("location")}
          label="Endereço ou localização"
          help={captureAvailable ? "Aparece na página ao publicar." : ""}
          maxLength={300}
        />
      )}
      {captureAvailable && (
        <>
          <Field
            {...field("whatsapp_number")}
            type="tel"
            autoComplete="tel"
            label="Número de WhatsApp"
            help="Use + e o código do país. O número ficará disponível no botão público."
            maxLength={40}
          />
          <label>
            Mensagem inicial do WhatsApp
            <textarea {...field("whatsapp_message")} maxLength={240} rows={2} />
          </label>
        </>
      )}
      <label>
        Formas de pagamento aceitas
        <textarea {...field("payment")} maxLength={500} rows={2} />
      </label>
      {shortcutsAvailable && (
        <>
          <Field {...field("pix_key")} label="Chave Pix" help="Cadastre a chave que a equipe pode compartilhar com clientes." maxLength={77} />
          <label>
            Instruções ou link de agendamento
            <textarea {...field("scheduling")} maxLength={400} rows={2} />
          </label>
        </>
      )}
      {reviewsAvailable && (
        <fieldset className="reviews-settings-fieldset">
          <legend>Avaliações no Google</legend>
          <Field
            {...field("google_review_url")}
            type="url"
            label="Link oficial de avaliação no Google"
            help="Use o link oficial do Perfil da Empresa no Google (https://g.page/r/.../review) ou por Place ID (https://search.google.com/local/writereview?placeid=...). Para obter: abra seu Perfil da Empresa no Google, acesse Pedir avaliações e copie o link."
            maxLength={300}
          />
          <Checkbox
            name="google_reviews_enabled"
            checked={draft.google_reviews_enabled}
            disabled={!editable}
            onChange={event => {
              const enabled = event.currentTarget.checked;
              setDraft(previous => ({ ...previous, google_reviews_enabled: enabled }));
            }}
          >
            Ativar convites de avaliação após atendimento ganho
          </Checkbox>
          <Field
            name="google_reviews_min_interval_days"
            type="number"
            min={1}
            max={365}
            label="Intervalo mínimo entre convites ao mesmo contato (dias)"
            help="Aplica o mesmo critério a todos os clientes elegíveis, sem filtro por nota."
            value={String(draft.google_reviews_min_interval_days)}
            readOnly={!editable}
            onChange={event => {
              const next = Number(event.currentTarget.value);
              setDraft(previous => ({
                ...previous,
                google_reviews_min_interval_days: Number.isFinite(next) && next >= 1 ? Math.min(365, Math.trunc(next)) : 30,
              }));
            }}
          />
          <small>
            Envios automáticos no encerramento dependem de canal homologado. Sem canal homologado, a equipe revisa o texto e registra o envio manual.
          </small>
        </fieldset>
      )}
      {available && !shortcutsAvailable && <p>Os campos de respostas rápidas aguardam a atualização do banco.</p>}
      {available && shortcutsAvailable && !reviewsAvailable && (
        <p>As configurações de avaliações no Google aguardam a atualização do banco.</p>
      )}
      {!available && <p role="status">A edição dos dados da empresa está indisponível neste ambiente.</p>}
      {message && <p role="status">{message}</p>}
      {editable && <Button type="submit" disabled={pending}>{pending ? "Salvando…" : "Salvar dados da empresa"}</Button>}
    </form>
  );
}
