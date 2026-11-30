import { loadWorkspace } from "@/lib/auth";
import { WorkspaceForm } from "@/features/account/AccountForm";
import { SignOutForm } from "@/features/account/SignOutForm";
import { PublicFrame } from "@/components/layout/PublicFrame";
export const dynamic = "force-dynamic";
export default async function Onboarding(){
 const {user,workspace:data,error}=await loadWorkspace();
 const profile = typeof user.user_metadata.full_name==="string" ? user.user_metadata.full_name.slice(0,100) : "";
 const company = typeof user.user_metadata.company==="string" ? user.user_metadata.company.slice(0,100) : "";
 return <PublicFrame title="Seu espaço"><p>Perfil {user.user_metadata.account_type==="PJ"?"empresarial":"pessoal"}. É aqui que seus pedidos e propostas ficam guardados. Dê um nome ao espaço para cadastrar seu primeiro orçamento.</p>{error?<p role="alert">Seu espaço ficou indisponível. Tente novamente mais tarde.</p>:<WorkspaceForm onboarding profile={data?.display_name??profile} name={data?.name??company} segment={data?.segment} objective={data?.objective}/>}<SignOutForm/></PublicFrame>
}
