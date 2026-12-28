import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "@/lib/validation.mjs";
import { ApiError } from "@/server/core/api";
import { readApprovedQuoteReceipt, readStudioQuotes } from "@/server/modules/crm/studio-quotes";
import { readActiveCatalog } from "@/server/modules/organizations/catalog";
import { readStudioEstablishmentProfile } from "@/server/modules/organizations/studio-profile";
import { StudioGoogleMapsReviewCard } from "@/features/reviews/StudioGoogleMapsReviewCard";
import { displayDate } from "@/features/crm/follow-ups";
import { ApprovedQuoteReceiptPanel } from "./ApprovedQuoteReceiptPanel";
import { formatDealAmount } from "./deal-money";
import { StudioQuoteEditor } from "./StudioQuoteEditor";
import { StudioQuoteShare } from "./StudioQuoteShare";
import { QuoteItems } from "./QuoteItems";
import { studioQuoteLabels, studioQuoteStatus, studioQuoteUrl, type StudioQuoteRow } from "./studio-quote-contract";
import "@/styles/quotes.css";

export type StudioQuoteOptions = {status?:string;page?:string;novo?:string;editar?:string};

function QuoteHistory({quote,timeZone}:{quote:StudioQuoteRow;timeZone:string}) {
  const local = new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short",timeZone});
  const timestamp = (date:string)=><time dateTime={date}>{local.format(new Date(date))}</time>;
  return <section className="quote-sheet" aria-labelledby="quote-history-heading">
    <h2 id="quote-history-heading">Histórico do orçamento</h2>
    <ul className="quote-history" role="list">
      <li><strong>Rascunho criado</strong>{timestamp(quote.created_at)}</li>
      {quote.quote_sent_at&&<li><strong>Link disponibilizado ao cliente</strong>{timestamp(quote.quote_sent_at)}</li>}
      {quote.quote_decided_at&&<li><strong>{quote.status==="approved"?"Aprovado pelo cliente":"Recusado pelo cliente"}</strong>{timestamp(quote.quote_decided_at)}</li>}
      {quote.status==="expired"&&<li><strong>Validade encerrada</strong>{timestamp(quote.quote_expires_at)}</li>}
    </ul>
  </section>;
}

export async function StudioQuotes({organization,timeZone,id,options,writable}:{
  organization:string;timeZone:string;id?:string;options:StudioQuoteOptions;writable:boolean;
}) {
  const status = studioQuoteStatus.safeParse(options.status).data;
  const page = z.coerce.number().int().min(1).max(500).safeParse(options.page).data??1;
  const [listing, studioProfile] = await Promise.all([
    readStudioQuotes(organization,{id,status,page}).catch(error=>{
      if (error instanceof ApiError && (error.code==="not_found"||error.code==="invalid")) notFound();
      return null;
    }),
    readStudioEstablishmentProfile(organization).catch(()=>null),
  ]);
  if (!listing) return <section className="commercial-page"><h1>Orçamentos</h1><p role="alert">Os orçamentos estão indisponíveis neste ambiente.</p></section>;
  const quote = id?listing.rows[0]:undefined;
  const edit = writable&&quote?.status==="draft"&&options.editar==="1";
  const create = writable&&!quote&&options.novo==="1";
  const listUrl=studioQuoteUrl(organization);

  if (edit||create) {
    const services=await readActiveCatalog(organization,"services").catch(()=>null);
    return <section className="commercial-page studio-quotes">
      <Link href={quote?studioQuoteUrl(organization,{id:quote.id}):listUrl} prefetch={false} className="quote-back">{edit?"Voltar ao orçamento":"Voltar aos orçamentos"}</Link>
      <h1>{edit?"Editar rascunho":"Novo orçamento"}</h1>
      {services?<StudioQuoteEditor organization={organization} services={services} record={quote}/>:<p role="alert">O catálogo de serviços está indisponível.</p>}
    </section>;
  }

  if (quote) {
    const detail=studioQuoteUrl(organization,{id:quote.id});
    const approvedReceipt = quote.status === "approved"
      ? await readApprovedQuoteReceipt(organization, quote.id).catch(() => null)
      : null;
    return <section className="commercial-page studio-quotes">
      <Link href={listUrl} prefetch={false} className="quote-back">Voltar aos orçamentos</Link>
      <header className="quote-heading"><span>{studioQuoteLabels[quote.status]}</span><h1>{quote.title}</h1></header>
      <div className="quote-detail-grid"><section className="quote-sheet" aria-labelledby="quote-detail-heading">
        <h2 id="quote-detail-heading">{quote.client_name}</h2>
        <p className="quote-secondary">{quote.quote_details.vehicle.brand} {quote.quote_details.vehicle.model} · {quote.quote_details.vehicle.plate}</p>
        <h3>Itens do orçamento</h3><QuoteItems lines={quote.quote_details.lines}/>
        <dl className="quote-facts"><div><dt>Total</dt><dd className="quote-total">{formatDealAmount(quote.total_cents)}</dd></div>
          <div><dt>Válido até</dt><dd><time dateTime={quote.expires_on}>{displayDate(quote.expires_on)}</time></dd></div></dl>
        {writable&&quote.status==="draft"&&<Link href={detail+"&editar=1"} prefetch={false} className="button secondary quote-print-hidden">Editar rascunho</Link>}
        {writable&&quote.status==="approved"&&<Link href={`/app/agenda?${new URLSearchParams({organization,novo:"1",quote:quote.id})}`} prefetch={false} className="button primary quote-print-hidden">Reservar box</Link>}
      </section><QuoteHistory quote={quote} timeZone={timeZone}/></div>
      {quote.status==="approved"&&<ApprovedQuoteReceiptPanel
        studio={quote.quote_details.studio}
        pixKey={approvedReceipt?.pix_key}
        reservation={approvedReceipt?.reservation}
        decidedAt={quote.quote_decided_at}
        quoteTitle={quote.title}
      />}
      {writable&&(quote.status==="draft"||quote.status==="sent")&&<div className="quote-print-hidden"><StudioQuoteShare organization={organization} id={quote.id} version={quote.current_version}/></div>}
      {studioProfile && <StudioGoogleMapsReviewCard initialProfile={studioProfile} clientName={quote.client_name}/>}
    </section>;
  }

  return <section className="commercial-page studio-quotes">
    <header className="quote-list-heading"><h1>Orçamentos</h1>{writable&&
      <Link className="button primary" prefetch={false} href={studioQuoteUrl(organization,{create:true})}>Novo orçamento</Link>}</header>
    <form className="sa-form quote-filters" action="/app/sales/proposals">
      <input type="hidden" name="organization" value={organization}/><input type="hidden" name="mode" value="quotes"/>
      <label>Status<select name="status" defaultValue={status??""}><option value="">Todos</option>
        {Object.entries(studioQuoteLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
      <button className="button secondary" type="submit">Filtrar</button>
    </form>
    <section className="quote-sheet" aria-label="Lista de orçamentos">
      {listing.rows.length?<ul className="quote-rows" role="list">{listing.rows.map(row=><li key={row.id}>
        <div><Link href={studioQuoteUrl(organization,{id:row.id})} prefetch={false}>{row.title}</Link>
          <p>{row.client_name} · {row.quote_details.vehicle.brand} {row.quote_details.vehicle.model}</p></div>
        <span className="quote-status">{studioQuoteLabels[row.status]}</span><strong>{formatDealAmount(row.total_cents)}</strong>
      </li>)}</ul>:<p>{status?"Nenhum orçamento com este status.":"Nenhum orçamento cadastrado."}</p>}
      {(page>1||listing.more)&&<nav className="sa-actions" aria-label="Páginas de orçamentos">
        {page>1&&<Link className="button secondary" prefetch={false} href={studioQuoteUrl(organization,{status,page:page-1})}>Anterior</Link>}
        {listing.more&&page<500&&<Link className="button secondary" prefetch={false} href={studioQuoteUrl(organization,{status,page:page+1})}>Próxima</Link>}
      </nav>}
    </section>
    {studioProfile && <StudioGoogleMapsReviewCard initialProfile={studioProfile}/>}
  </section>;
}
