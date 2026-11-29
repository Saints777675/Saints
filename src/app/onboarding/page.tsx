import { loadWorkspace } from "@/lib/auth";
import { WorkspaceForm } from "@/features/account/AccountForm";
import { SignOutForm } from "@/features/account/SignOutForm";
import { PublicFrame } from "@/components/layout/PublicFrame";
export const dynamic = "force-dynamic";
export default async function Onboarding(){
 const {user,workspace:data,error}=await loadWorkspace();
 const profile = typeof user.user_metadata.full_name==="string" ? user.user_metadata.full_name.slice(0,100) : "";
 return <PublicFrame title="Seu workspace"><p>Perfil {user.user_metadata.account_type==="PJ"?"empresarial":"pessoal"}. Personalize seu espaço. Depois, registre seu primeiro orçamento pelo painel de retornos.</p>{error?<p role="alert">O workspace ficou indisponível. Tente novamente mais tarde.</p>:<WorkspaceForm profile={data?.display_name??profile} name={data?.name} segment={data?.segment} objective={data?.objective}/>}<SignOutForm/></PublicFrame>
}
