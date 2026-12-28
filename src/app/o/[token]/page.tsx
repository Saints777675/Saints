import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { brand } from "@/config/brand";
import { QuoteItems } from "@/features/commercial/QuoteItems";
import { formatDealAmount } from "@/features/commercial/deal-money";
import { displayDate } from "@/features/crm/follow-ups";
import { ApiError } from "@/server/core/api";
import { readPublicStudioQuote } from "@/server/modules/crm/studio-quotes";
import { QuoteDecisionPanel } from "./QuoteDecisionPanel";
import "@/styles/quotes.css";

export const metadata:Metadata = {title:`Orçamento · ${brand.name}`,robots:{index:false,follow:false,nocache:true},referrer:"no-referrer"};
export const dynamic = "force-dynamic";

export default async function PublicQuotePage({params}:{params:Promise<{token:string}>}) {
  const {token} = await params;
  const quote = await readPublicStudioQuote(token).catch(error=>error instanceof ApiError?error:new ApiError("unavailable"));
  if (!quote) notFound();
  if (quote instanceof ApiError) return <main className="public-quote"><h1>Orçamento indisponível</h1>
    <p role="alert">{quote.message}</p></main>;
  return <main className="public-quote">
    <header className="quote-heading"><span>{brand.name}</span><h1>Orçamento</h1><p>{quote.studio}</p></header>
    <section className="quote-sheet" aria-labelledby="quote-vehicle">
      <h2 id="quote-vehicle">{quote.vehicle.brand} {quote.vehicle.model}</h2>
      <p className="quote-secondary">{quote.vehicle.plate}</p>
      <h3>Itens do orçamento</h3>
      <QuoteItems lines={quote.lines}/>
      <dl className="quote-facts"><div><dt>Total</dt><dd className="quote-total">{formatDealAmount(quote.total_cents)}</dd></div>
        <div><dt>Válido até</dt><dd><time dateTime={quote.expires_on}>{displayDate(quote.expires_on)}</time></dd></div></dl>
    </section>
    <QuoteDecisionPanel
      token={token}
      studio={quote.studio}
      initial={quote.status}
      initialPixKey={quote.pix_key}
      initialReservation={quote.reservation}
    />
  </main>;
}
