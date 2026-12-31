"use client";
import { useActionState, useState } from "react";
import { Button, Checkbox, Field } from "@/components/ui/controls";
import { submitAccount, saveWorkspace, resendVerification } from "./actions";
import { newPasswordLength } from "./password-policy";

type SocialProvider = { id: string; label: string };

function PasswordField({ name, help = "", autoComplete, reveal }: {
  name: "password" | "confirm";
  help?: string;
  autoComplete: "current-password" | "new-password";
  reveal: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const action = visible ? "Ocultar" : "Mostrar";
  const target = name === "password" ? "senha" : "confirmação de senha";
  return <Field name={name} label={name === "password" ? "Senha" : "Confirme sua senha"} help={help}
    type={visible ? "text" : "password"} autoComplete={autoComplete} autoCapitalize="none" spellCheck={false} required
    {...(autoComplete === "new-password" ? newPasswordLength : {})}
    trailing={reveal && <Button variant="secondary" aria-label={action + " " + target} onClick={() => setVisible(current => !current)}>{action}</Button>} />;
}

export function AccountForm({ mode, enabled, providers }: { mode: string; enabled: boolean; providers: readonly SocialProvider[] }) {
  const [remember, setRemember] = useState(false);
  const [message, action, pending] = useActionState(submitAccount.bind(null, mode), "");
  const registration = mode === "register";
  const reset = mode === "reset-password";
  return <>
    <form action={action} className="sa-form">
      {registration && <Field name="name" label="Seu nome completo" help="" required maxLength={100} />}
      {registration && (
        <fieldset className="sa-studio-fieldset">
          <legend>Dados da sua estética automotiva</legend>
          <Field name="studio_name" label="Nome da estética automotiva" help="Nome exibido nos orçamentos e no link do Google Maps." required maxLength={100} />
          <Field name="studio_location" label="Localização (cidade / bairro / UF)" help="Ex.: Laranjeiras, Serra - ES" required maxLength={120} />
          <Field name="studio_address" label="Endereço completo" help="Ex.: Av. Central, 1240 — usado para gerar o link do Google Maps para avaliações." required maxLength={200} />
          <Field name="studio_whatsapp" label="WhatsApp do estúdio" help="Ex.: (27) 99999-0000" type="tel" required maxLength={40} />
        </fieldset>
      )}
      {!reset && <Field name="email" label="E-mail" help="" type="email" autoComplete="email" required />}
      {mode !== "forgot-password" && <PasswordField name="password" help={registration || reset ? "De 6 a 12 caracteres. Senhas expostas em vazamentos são recusadas." : ""} autoComplete={mode === "login" ? "current-password" : "new-password"} reveal={!reset} />}
      {(registration || reset) && <PasswordField name="confirm" autoComplete="new-password" reveal={registration} />}
      {registration && <Checkbox name="terms" required>Aceito os <a href="/terms" target="_blank" rel="noreferrer">Termos de Uso</a>.</Checkbox>}
      {(registration || mode === "login") && <Checkbox name="remember" checked={remember} onChange={event => setRemember(event.target.checked)}>Manter conectado neste navegador</Checkbox>}
      <p role="status">{message || (!enabled && "Contas indisponíveis neste ambiente.")}</p>
      <Button type="submit" disabled={!enabled || pending}>{pending ? "Aguarde…" : registration ? "Criar conta" : reset ? "Alterar senha" : mode === "login" ? "Entrar" : "Solicitar recuperação"}</Button>
    </form>
    {providers.length > 0 && <SocialSignIn providers={providers} remember={remember} />}
  </>;
}

export function VerificationResendForm({ enabled }: { enabled: boolean }) {
  const [message, action, pending] = useActionState(resendVerification, "");
  return <form action={action} className="sa-form">
    <Field name="email" label="E-mail cadastrado" help="Enviaremos um novo link de confirmação." type="email" autoComplete="email" required />
    <p role="status">{message}</p>
    <Button type="submit" disabled={!enabled || pending}>{pending ? "Enviando…" : "Reenviar confirmação"}</Button>
  </form>;
}

function SocialSignIn({ providers, remember }: { providers: readonly SocialProvider[]; remember: boolean }) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  async function begin(provider: SocialProvider) {
    setPending(true);
    setMessage(`Conectando ao ${provider.label}…`);
    try {
      const response = await fetch("/auth/social/" + provider.id + (remember ? "?remember=1" : ""), {
        method: "POST", mode: "same-origin", referrerPolicy: "same-origin", redirect: "error",
      });
      if (!response.ok) throw new Error("OAuth indisponível");
      const { url } = await response.json();
      window.location.assign(url);
    } catch {
      setPending(false);
      setMessage("O acesso social está indisponível. Tente novamente ou entre por e-mail.");
    }
  }

  return <>
    <div className="sa-links">{providers.map(provider =>
      <Button key={provider.id} variant="secondary" disabled={pending} onClick={() => void begin(provider)}>
        Continuar com {provider.label}
      </Button>
    )}</div>
    {message && <p role="status">{message}</p>}
  </>;
}

export function WorkspaceForm({ profile, name = "", segment = "", objective = "", studioLocation = "", studioAddress = "", studioWhatsapp = "", onboarding = false }: {
  profile: string;
  name?: string;
  segment?: string;
  objective?: string;
  studioLocation?: string;
  studioAddress?: string;
  studioWhatsapp?: string;
  onboarding?: boolean;
}) {
  const [message, action, pending] = useActionState(saveWorkspace, "");
  return <form action={action} className="sa-form">
    <Field name="display_name" label="Seu nome" defaultValue={profile} required maxLength={100} help="" />
    <Field name="name" label="Nome do seu espaço" defaultValue={name} required maxLength={100} help={onboarding ? "Informe o nome da sua estética automotiva." : ""} />
    {onboarding ? <>
      <Field name="studio_location" label="Localização (cidade / bairro / UF)" defaultValue={studioLocation} maxLength={120} help="Ex.: Laranjeiras, Serra - ES" />
      <Field name="studio_address" label="Endereço completo" defaultValue={studioAddress} maxLength={200} help="Usado para gerar o link do Google Maps para os clientes avaliarem o estúdio." />
      <Field name="studio_whatsapp" label="WhatsApp do estúdio" type="tel" defaultValue={studioWhatsapp} maxLength={40} help="Ex.: (27) 99999-0000" />
    </> : <>
      <Field name="segment" label="Segmento (opcional)" defaultValue={segment} maxLength={80} help="" />
      <Field name="objective" label="Principal objetivo (opcional)" defaultValue={objective} maxLength={120} help="" />
    </>}
    <p role="status">{message}</p>
    <div className="sa-actions"><Button type="submit" disabled={pending}>{pending ? "Salvando…" : onboarding ? "Criar meu espaço" : "Salvar alterações"}</Button></div>
  </form>;
}
