import Link from "next/link";
import { currentWorkspace } from "@/server/modules/organizations/experience";
import { ApiError } from "@/server/core/api";
import { readStudioMaintenanceReturns } from "@/server/modules/operations/studio-today";
import { readStudioEstablishmentProfile } from "@/server/modules/organizations/studio-profile";
import { StudioGoogleMapsReviewCard } from "@/features/reviews/StudioGoogleMapsReviewCard";
import { CommercialCrmBuilder } from "@/features/assistant/CommercialCrmBuilder";
import { CommercialWorkspace } from "./CommercialWorkspace";
import { commercialUrl, type CommercialView } from "./contracts";
import { StudioQuotes, type StudioQuoteOptions } from "./StudioQuotes";
import { studioQuoteUrl } from "./studio-quote-contract";
import "@/styles/commercial.css";

export const commercialLabels: Record<CommercialView,[string,string]> = {
  leads:["Leads","Registre interessados, qualifique contatos e abra negociações no funil."],
  opportunities:["Negociações","Acompanhe cada oportunidade desde o primeiro contato até a decisão."],
  proposals:["Propostas","Prepare, revise e registre a aprovação de propostas e orçamentos."],
  activities:["Atividades comerciais","Consulte mudanças de etapa, notas, respostas e aprovações do seu espaço."],
  contacts:["Clientes e contatos","Acompanhe as pessoas, as empresas e os registros vinculados a cada relacionamento."],
  documents:["Documentos","Crie documentos comerciais, consulte versões e exporte em PDF."],
  "follow-ups":["Retornos comerciais","Planeje o próximo contato e consulte o histórico de cada lead."],
};

export async function CommercialPage({organization,view="leads",record,deal,contact,offer,openOnly=false,studioQuotes}:{organization?:string;view?:CommercialView;record?:string;deal?:string;contact?:string;offer?:boolean;openOnly?:boolean;studioQuotes?:StudioQuoteOptions}) {
  const active=await currentWorkspace(organization).catch(error=>{
    if (error instanceof ApiError && error.code==="not_found") return undefined;
    throw error;
  });
  if (!active) return <><h1>Vendas</h1><p>Escolha um espaço ao qual você tem acesso.</p></>;
  if (active.segment && view==="proposals" && studioQuotes) return <StudioQuotes organization={active.id}
    timeZone={active.timeZone} id={record} options={studioQuotes} writable={active.role==="owner"||active.role==="member"}/>;
  const essential=active.plan!=="pro";
  const studioContacts=active.segment==="estetica_automotiva" && view==="contacts";
  const [initialReturns, studioProfile] = studioContacts
    ? await Promise.all([
        readStudioMaintenanceReturns(active.id,{status:"all"}).catch(()=>null),
        readStudioEstablishmentProfile(active.id).catch(()=>null),
      ])
    : [undefined, null];
  const [title,description]=studioContacts
    ? ["Clientes e veículos","Vincule vários veículos por cliente e acompanhe a lista manual de retornos de manutenção."]
    : active.segment && view==="opportunities" && !openOnly
    ? ["Orçamentos","Acompanhe cada pedido de orçamento e a próxima conversa com o cliente."]
    : openOnly?["Orçamentos em aberto","Consulte os orçamentos abertos e organize o próximo retorno."]:essential&&view==="opportunities"
    ? ["Funil","Veja em que ponto está cada negociação e escolha o próximo passo."]
    : commercialLabels[view];
  return <section className="commercial-page">
    <div className="commercial-heading">
      <p className={studioContacts?"today-overline":undefined}>{studioContacts?"Busca por nome, WhatsApp ou placa":"Seu espaço comercial"}</p>
      <h1>{title}</h1>
      <p>{description}</p>
    </div>
    {active.segment&&view==="proposals"&&<Link className="button secondary" prefetch={false} href={studioQuoteUrl(active.id)}>Orçamentos do estúdio</Link>}
    {!essential&&!studioContacts&&<nav className="commercial-nav" aria-label="Áreas comerciais">
      {Object.entries(commercialLabels).map(([key,[label]])=><Link key={key} className="button secondary" aria-current={view===key?"page":undefined} prefetch={false} href={commercialUrl(active.id,key as CommercialView)}>{label}</Link>)}
    </nav>}
    <CommercialWorkspace key={`${active.id}/${view}/${record??""}/${deal??""}/${contact??""}/${String(offer)}/${openOnly}`} organization={active.id} role={active.role} essential={essential} view={view} record={record} deal={deal} contact={contact} offer={offer} openOnly={openOnly} studioContacts={studioContacts} initialReturns={initialReturns}/>
    {studioProfile && <StudioGoogleMapsReviewCard initialProfile={studioProfile}/>}
    {!essential&&view==="opportunities"&&!record&&active.role!=="viewer"&&<CommercialCrmBuilder organizationId={active.id}/>}
  </section>;
}
