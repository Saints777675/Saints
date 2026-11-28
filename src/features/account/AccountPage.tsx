import Link from "next/link";
import { AccountForm } from "./AccountForm";
import { PublicFrame } from "@/components/layout/PublicFrame";
import { authEnabled, requireUser } from "@/lib/auth";
import { configuredSocialProviders } from "./social";

const titles = {
  login:"Entrar na Saints", register:"Criar conta", "forgot-password":"Recuperar senha",
  "reset-password":"Definir nova senha", "verify-email":"Confirme seu e-mail",
} as const;
export async function AccountPage({mode,searchParams}: {mode:keyof typeof titles; searchParams:Promise<{invalid?:string}>}){
  const enabled=authEnabled();
  if(mode==="reset-password" && enabled) await requireUser();
  const {invalid}=await searchParams;
  const providers=enabled&&(mode==="login"||mode==="register")?configuredSocialProviders():[];
  return <PublicFrame title={titles[mode]}>
    {mode==="login" && invalid==="1"&&<p role="alert">O acesso social ficou indisponível. Tente novamente ou entre por e-mail.</p>}
    {mode==="forgot-password" && invalid==="1" && (
      <p role="alert">O link de recuperação expirou ou já foi utilizado. Solicite um novo link abaixo.</p>
    )}
    {mode==="verify-email" ?
      <p>{invalid?"O link expirou ou já foi utilizado. Abra o e-mail mais recente ou solicite recuperação.":"Confira a caixa de entrada e abra o link de confirmação para continuar."}</p> :
      <AccountForm mode={mode} enabled={enabled}/>}
    {providers.length>0&&<div className="sa-links">{providers.map(provider=>
      <a key={provider.id} href={"/auth/social/"+provider.id} className="button secondary">Continuar com {provider.label}</a>
    )}</div>}
    <div className="sa-links">
      {mode!=="login" && <Link prefetch={false} href="/login">Entrar</Link>}
      {mode==="login" && <><Link prefetch={false} href="/register">Criar conta</Link><Link prefetch={false} href="/forgot-password">Esqueci minha senha</Link></>}
      {mode==="verify-email" && <Link prefetch={false} href="/forgot-password">Recuperar acesso</Link>}
      <Link prefetch={false} href="/demo">Explorar demonstração</Link>
    </div>
  </PublicFrame>;
}
