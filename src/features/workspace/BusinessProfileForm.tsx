"use client";

<<<<<<< HEAD
import { useActionState, useState, type ChangeEvent } from "react";
import { Button, Checkbox, Field } from "@/components/ui/controls";
import { saveBusinessProfile } from "./business-profile-action";
import type { BusinessProfile } from "./business-profile";

export function BusinessProfileForm({
  organization,
  profile,
  editable,
  available,
  shortcutsAvailable,
  reviewsAvailable = false,
}: {
  organization: string;
  profile: BusinessProfile;
  editable: boolean;
  available: boolean;
  shortcutsAvailable: boolean;
  reviewsAvailable?: boolean;
}) {
  const [message, action, pending] = useActionState(saveBusinessProfile.bind(null, organization), "");
  const [draft, setDraft] = useState(profile);
  function field(name: "business_name" | "hours" | "services" | "payment" | "pix_key" | "location" | "scheduling" | "google_review_url") {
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
      <Field {...field("business_name")} label="Nome do negócio" help="" maxLength={100} minLength={2} required />
      <label>
        Horário de atendimento
        <textarea {...field("hours")} maxLength={300} rows={2} />
      </label>
      <label>
        Serviços e preços
        <textarea {...field("services")} maxLength={2000} rows={3} />
      </label>
      <label>
        Formas de pagamento aceitas
        <textarea {...field("payment")} maxLength={500} rows={2} />
      </label>
      {shortcutsAvailable && (
        <>
          <Field {...field("pix_key")} label="Chave Pix" help="Cadastre a chave que a equipe pode compartilhar com clientes." maxLength={77} />
          <Field {...field("location")} label="Localização ou endereço" help="" maxLength={300} />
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
=======
import { useActionState } from "react";
import { Button, Field } from "@/components/ui/controls";
import { saveBusinessProfile } from "./business-profile-action";

export type BusinessProfile = {business_name:string;hours:string;services:string;payment:string};

export function BusinessProfileForm({organization,profile,editable,available}:{organization:string;profile:BusinessProfile;editable:boolean;available:boolean}) {
  const [message,action,pending]=useActionState(saveBusinessProfile.bind(null,organization),"");
  return <form className="sa-form" action={action}>
    <Field name="business_name" label="Nome do negócio" help="" defaultValue={profile.business_name} maxLength={100} minLength={2} required readOnly={!editable}/>
    <label>Horário de atendimento<textarea name="hours" defaultValue={profile.hours} maxLength={300} rows={2} readOnly={!editable}/></label>
    <label>Serviços e preços<textarea name="services" defaultValue={profile.services} maxLength={2000} rows={3} readOnly={!editable}/></label>
    <label>Formas de pagamento aceitas<textarea name="payment" defaultValue={profile.payment} maxLength={500} rows={2} readOnly={!editable}/></label>
    {!available&&<p role="status">A edição dos dados da empresa está indisponível neste ambiente.</p>}
    {message&&<p role="status">{message}</p>}
    {editable&&<Button type="submit" disabled={pending}>{pending?"Salvando…":"Salvar dados da empresa"}</Button>}
  </form>;
>>>>>>> 71727aca6a0933c66e0afa33964c0a2e57b3e398
}
