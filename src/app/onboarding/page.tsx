import { redirect } from "next/navigation";
import { openStudioAccessEnabled } from "@/config/environment";
import { loadWorkspace } from "@/lib/auth";
import { WorkspaceForm } from "@/features/account/AccountForm";
import { SignOutForm } from "@/features/account/SignOutForm";
import { PublicFrame } from "@/components/layout/PublicFrame";

export const dynamic = "force-dynamic";

export default async function Onboarding() {
  if (openStudioAccessEnabled()) redirect("/app");
  const { user, workspace: data, error } = await loadWorkspace();
  const profile = typeof user.user_metadata.full_name === "string" ? user.user_metadata.full_name.slice(0, 100) : "";
  const studioName = typeof user.user_metadata.studio_name === "string"
    ? user.user_metadata.studio_name.slice(0, 100)
    : typeof user.user_metadata.company === "string"
    ? user.user_metadata.company.slice(0, 100)
    : "";
  const studioLocation = typeof user.user_metadata.studio_location === "string" ? user.user_metadata.studio_location.slice(0, 120) : "";
  const studioAddress = typeof user.user_metadata.studio_address === "string" ? user.user_metadata.studio_address.slice(0, 200) : "";
  const studioWhatsapp = typeof user.user_metadata.studio_whatsapp === "string" ? user.user_metadata.studio_whatsapp.slice(0, 40) : "";

  return <PublicFrame title="Cadastre sua estética automotiva">
    <p>Confirme o nome, a localização, o endereço e o WhatsApp do seu estabelecimento para abrir o painel de Estética Automotiva.</p>
    {error
      ? <p role="alert">Seu espaço ficou indisponível. Tente novamente mais tarde.</p>
      : <WorkspaceForm
          onboarding
          profile={data?.display_name ?? profile}
          name={data?.name ?? studioName}
          studioLocation={studioLocation}
          studioAddress={studioAddress}
          studioWhatsapp={studioWhatsapp}
        />}
    <SignOutForm/>
  </PublicFrame>;
}
