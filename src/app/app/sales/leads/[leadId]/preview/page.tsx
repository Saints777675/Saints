import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { displayDate } from "@/features/crm/follow-ups";
import { commercialUrl } from "@/features/commercial/contracts";
import { prospectFields, prospectSources } from "@/features/commercial/prospect-preview";
import { ApiError } from "@/server/core/api";
import { reviewedProspectPreview } from "@/server/modules/crm/prospect-previews";

export const metadata: Metadata = {
  title: "Prévia privada da empresa",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type Props = { params: Promise<{ leadId: string }>; searchParams: Promise<{ organization?: string }> };

export default async function PreviewPage({ params, searchParams }: Props) {
  const [{ leadId }, { organization }] = await Promise.all([params, searchParams]);
  if (!organization) notFound();
  const preview = await reviewedProspectPreview(organization, leadId).catch(error => {
    if (error instanceof ApiError && error.code === "unauthenticated") redirect("/login");
    if (error instanceof ApiError && ["invalid", "not_found", "forbidden"].includes(error.code)) notFound();
    throw error;
  });

  return <section className="commercial-page">
    <div className="commercial-heading">
      <p>Demonstração privada com dados do prospect</p>
      <h1>{preview.business_name || "Prévia da empresa"}</h1>
      <p>Revisada · {prospectSources[preview.source]} · {preview.consulted_on ? displayDate(preview.consulted_on) : "Sem consulta automática"}</p>
      {preview.sourced_fields.length > 0 && <p>Esta demonstração inclui campos fictícios do simulador.</p>}
    </div>
    <div className="sa-card">
      <dl className="commercial-data">
        {prospectFields.map(({ key, label }) => <div key={key}>
          <dt>{label}</dt>
          <dd className="commercial-note">{preview[key] || "Não encontrado"}</dd>
          {preview[key] && <dd>{preview.sourced_fields.includes(key) ? "Fonte simulada" : "Digitado"}</dd>}
        </div>)}
      </dl>
    </div>
    <div className="sa-actions">
      <Link className="button secondary" href={commercialUrl(organization, "leads", { id: leadId })} prefetch={false}>Voltar ao lead</Link>
    </div>
  </section>;
}
