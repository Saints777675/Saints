import Link from "next/link";
import { loadWorkspace } from "@/lib/auth";
import { WorkspaceForm } from "@/features/account/AccountForm";
import { SignOutForm } from "@/features/account/SignOutForm";
import { CookieControls } from "@/features/public/CookieControls";
import { forbidden, notFound } from "next/navigation";
import { currentWorkspace } from "@/server/modules/organizations/experience";
import { organizationAccess } from "@/server/modules/organizations/access";
import { readBusinessProfile } from "@/server/modules/organizations/business-profile";
import { CapturePanel } from "@/features/capture/CapturePanel";
import { captureDashboard } from "@/server/modules/organizations/capture";
import { GoogleReviewsPanel } from "@/features/reviews/GoogleReviewsPanel";
import { BusinessProfileForm } from "./BusinessProfileForm";
import { emptyBusinessProfile } from "./business-profile";
import { AiSimulator } from "./AiSimulator";
import { canOpenWorkspaceSettings } from "./command-catalog";
import { isSaintsOperator, readStudioTeam } from "@/server/modules/organizations/studio-access";
import { SaintsStudioAccess, StudioTeam } from "./StudioAccess";
import { ApiError } from "@/server/core/api";
import { readCatalogSettings } from "@/server/modules/organizations/catalog";
import { StudioCatalogSettings } from "./StudioCatalogSettings";
import { automotiveSegment, workspaceResourceLabels } from "@/config/segments";
import { CheckCircle2 } from "lucide-react";

const settingsTitles: Record<string, string> = {
  profile: "Perfil",
  workspace: "Seu espaço",
  security: "Segurança",
  privacy: "Privacidade",
  appearance: "Aparência",
};

export async function Settings({ demo, view, organization }: { demo: boolean; view?: string; organization?: string }) {
  const title = view ? settingsTitles[view] : "Configurações";
  if (demo) {
    return (
      <>
        <h1>{title}</h1>
        <p>Preferências da demonstração neste navegador.</p>
        {(!view || view === "privacy") && <CookieControls />}
        {view === "appearance" && <p>A demonstração usa a identidade escura da Saints.</p>}
        <div className="sa-links">
          <Link prefetch={false} href="/demo">Reiniciar demonstração</Link>
          <Link prefetch={false} href="/login">Entrar em uma conta</Link>
        </div>
      </>
    );
  }

  const active = await currentWorkspace(organization).catch(error => {
    if (error instanceof ApiError && error.code === "not_found") notFound();
    throw error;
  });
  if (!canOpenWorkspaceSettings(active)) forbidden();
  const { user, workspace: data } = await loadWorkspace();
  const businessView = !view || view === "workspace";
  const essentialBusiness = businessView && (Boolean(active?.segment) || active?.plan !== "pro");
  const business = essentialBusiness || view === "workspace" ? <BusinessSettings workspace={active} /> : null;
  const [team, operator, catalog] = await Promise.all([
    businessView && active?.segment ? readStudioTeam(active.id).catch(()=>null) : null,
    businessView ? isSaintsOperator() : false,
    businessView && active?.segment ? readCatalogSettings(active.id).catch(()=>null) : null,
  ]);
  if (active?.segment && businessView) {
    return <div className="studio-settings">
      <header className="studio-settings-heading">
        <h1>Configurações</h1>
        <p className="studio-segment"><CheckCircle2 size={16} aria-hidden="true"/><span>Segmento ativo</span>
          <strong>{automotiveSegment.name}</strong></p>
      </header>
      <StudioCatalogSettings key={active.id} organization={active.id} initial={catalog} resource={workspaceResourceLabels[active.segment]}/>
      <StudioTeam key={`${active.id}-team`} organization={active.id} initial={team}/>
      {operator&&<><SaintsStudioAccess/><Link className="button secondary" href="/app/pilot">Dados do piloto</Link></>}
      <details className="sa-card studio-other-settings">
        <summary>Outras configurações da empresa</summary>
        {business}
      </details>
      <footer className="essential-business-footer">
        <Link prefetch={false} href="/forgot-password">Alterar senha</Link>
        <SignOutForm/>
      </footer>
    </div>;
  }
  const studioControls = operator ? <><SaintsStudioAccess/><Link className="button secondary" href="/app/pilot">Dados do piloto</Link></> : null;
  if (essentialBusiness) {
    return (
      <>
        <h1>Minha Empresa</h1>
        {studioControls}
        {business}
        <footer className="essential-business-footer">
          <Link prefetch={false} href="/forgot-password">Alterar senha</Link>
          <SignOutForm />
        </footer>
      </>
    );
  }
  return (
    <>
      <h1>{title}</h1>
      {studioControls}
      {(!view || view === "profile" || view === "workspace") && (
        <section className="sa-card">
          <h2>Perfil e espaço</h2>
          <p>Conta {user.user_metadata.account_type === "PJ" ? "Pessoa Jurídica" : "Pessoa Física"}</p>
          {data ? (
            <WorkspaceForm profile={data.display_name} name={data.name} segment={data.segment} objective={data.objective} />
          ) : (
            <p>O workspace está indisponível.</p>
          )}
        </section>
      )}
      {business && (
        <>
          <h2>Minha Empresa</h2>
          {business}
        </>
      )}
      {(!view || view === "security") && (
        <section className="sa-card">
          <h2>Segurança e conta</h2>
          <div className="sa-links">
            <Link prefetch={false} href="/forgot-password">Alterar senha por e-mail</Link>
            <Link prefetch={false} href="/app/plans">Consultar planos</Link>
          </div>
          <SignOutForm />
        </section>
      )}
      {(!view || view === "privacy") && (
        <section className="sa-card">
          <h2>Privacidade e preferências</h2>
          <CookieControls />
        </section>
      )}
      {(!view || view === "appearance") && (
        <section className="sa-card">
          <h2>Tema</h2>
          <p>A interface usa o tema escuro da Saints.</p>
        </section>
      )}
    </>
  );
}

async function BusinessSettings({ workspace }: { workspace?: Awaited<ReturnType<typeof currentWorkspace>> }) {
  if (!workspace) {
    return (
      <section className="sa-card" aria-label="Dados do negócio">
        <p>Escolha uma empresa à qual você tem acesso.</p>
      </section>
    );
  }
  const { id, name, role } = workspace;
  const result = await organizationAccess(id, "read")
    .then(({ client }) => readBusinessProfile(client, id))
    .catch(() => null);
  const available = Boolean(result?.available);
  const editable = available && (role === "owner" || role === "admin");
  const writable = available && role !== "viewer";
  const captureAvailable = Boolean(result?.captureAvailable);
  const reviewsAvailable = Boolean(result?.reviewsAvailable);
  const dashboard = captureAvailable ? await captureDashboard(id, editable).catch(() => null) : null;

  return (
    <>
      <div className={editable ? "business-settings-grid" : undefined}>
        <section className="sa-card" aria-label="Dados do negócio">
          <BusinessProfileForm
            key={id}
            organization={id}
            profile={result?.profile ?? { ...emptyBusinessProfile, business_name: name }}
            available={available}
            editable={editable}
            shortcutsAvailable={Boolean(result?.shortcutsAvailable)}
            captureAvailable={captureAvailable}
            reviewsAvailable={reviewsAvailable}
            prospects={dashboard?.prospects}
          />
          {dashboard?.prospectUnavailable && <p>A importação de prévias do prospect está indisponível no momento.</p>}
        </section>
        {editable && <AiSimulator key={id} organization={id} configured={Boolean(result?.profile)} />}
      </div>
      {dashboard && (
        <CapturePanel
          key={id + "-capture"}
          organization={id}
          page={dashboard.page}
          profileRevision={result?.profile?.capture_revision}
          whatsapp={result?.profile?.whatsapp_number}
          editable={editable}
          totals={dashboard.totals}
          metricsAvailable={dashboard.metricsAvailable}
        />
      )}
      {captureAvailable && !dashboard && <p>A Página Expressa está indisponível neste ambiente.</p>}
      <GoogleReviewsPanel key={id + "-reviews"} organization={id} writable={writable} available={reviewsAvailable} />
    </>
  );
}
