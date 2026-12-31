import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountForm, VerificationResendForm } from "./AccountForm";
import { PublicFrame } from "@/components/layout/PublicFrame";
import { isDemoMode } from "@/config/site";
import { authEnabled, loadIdentity, requireUser } from "@/lib/auth";
import { configuredSocialProviders } from "./social";

const titles = {
  login: "Entrar na Saints",
  register: "Cadastre sua estética automotiva",
  "forgot-password": "Recuperar senha",
  "reset-password": "Definir nova senha",
  "verify-email": "Confirme seu e-mail",
} as const;

export async function AccountPage({ mode, searchParams }: { mode: keyof typeof titles; searchParams: Promise<{ invalid?: string }> }) {
  if (isDemoMode()) redirect("/app");
  const enabled = authEnabled();
  const canSignIn = mode === "login" || mode === "register";
  if (canSignIn && await loadIdentity()) redirect("/app");
  if (mode === "reset-password" && enabled) await requireUser();
  const { invalid } = await searchParams;
  const providers = enabled && canSignIn ? configuredSocialProviders() : [];
  return <PublicFrame title={titles[mode]}>
    {mode === "login" && invalid === "1" && <p role="alert">O acesso social ficou indisponível. Tente novamente ou entre por e-mail.</p>}
    {mode === "forgot-password" && invalid === "1" && (
      <p role="alert">O link de recuperação expirou ou já foi utilizado. Solicite um novo link abaixo.</p>
    )}
    {mode === "register" && (
      <p>Crie sua conta e informe os dados da sua estética automotiva (nome, localização, endereço e WhatsApp) para abrir o painel.</p>
    )}
    {mode === "verify-email" ?
      <>
        <p>{invalid ? "O link expirou ou já foi utilizado. Abra o e-mail mais recente ou entre se já confirmou o endereço." : "Abra o link no e-mail para confirmar sua conta. A Saints vai abrir a tela onde você dá um nome ao seu espaço."}</p>
        <p>Se a mensagem não chegou, confira o spam. Se você digitou o endereço errado, volte ao cadastro para corrigir.</p>
        <VerificationResendForm enabled={enabled} />
      </> :
      <AccountForm mode={mode} enabled={enabled} providers={providers} />}
    <div className="sa-links">
      {mode !== "login" && <Link prefetch={false} href="/login">Entrar</Link>}
      {mode === "login" && <><Link prefetch={false} href="/register">Criar conta</Link><Link prefetch={false} href="/forgot-password">Esqueci minha senha</Link></>}
      {mode === "verify-email" && <><Link prefetch={false} href="/register">Voltar ao cadastro</Link><Link prefetch={false} href="/forgot-password">Recuperar acesso</Link></>}
    </div>
  </PublicFrame>;
}
