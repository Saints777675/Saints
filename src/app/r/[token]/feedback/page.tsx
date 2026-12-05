import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { readPublicReviewLanding } from "@/server/modules/reviews/service";
import { PublicPrivateFeedbackForm } from "./PublicPrivateFeedbackForm";

export const metadata: Metadata = {
  title: "Avaliar atendimento",
  robots: { index: false, follow: false },
};

export default async function PublicReviewFeedbackPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const landing = await readPublicReviewLanding(token);
  if (!landing) notFound();

  return (
    <main className="public-frame">
      <h1>Avalie seu atendimento em {landing.businessName}</h1>
      <p>
        Sua opinião ajuda outras pessoas a conhecerem o serviço. Você pode registrar sua avaliação pública no Google pelo botão abaixo.
      </p>
      <section className="sa-card" aria-label="Avaliação pública no Google">
        <h2>Avaliação pública no Google</h2>
        <p>O botão abaixo abre a página oficial de avaliações desta empresa no Google.</p>
        <div className="sa-actions">
          <a className="button primary" href={`/r/${token}`} rel="noopener noreferrer">
            Avaliar no Google
          </a>
        </div>
      </section>
      <PublicPrivateFeedbackForm token={token} initiallySubmitted={landing.feedbackSubmitted} />
    </main>
  );
}
