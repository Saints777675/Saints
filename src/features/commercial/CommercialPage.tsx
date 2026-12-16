import Link from "next/link";
import { currentWorkspace } from "@/server/modules/organizations/experience";
import { ApiError } from "@/server/core/api";
import { CommercialCrmBuilder } from "@/features/assistant/CommercialCrmBuilder";
import { CommercialWorkspace } from "./CommercialWorkspace";
import { commercialUrl, type CommercialView } from "./contracts";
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

export async function CommercialPage({organization,view="leads",record,deal,contact,offer,openOnly=false}:{organization?:string;view?:CommercialView;record?:string;deal?:string;contact?:string;offer?:boolean;openOnly?:boolean}) {
  const active=await currentWorkspace(organization).catch(error=>{
    if (error instanceof ApiError && error.code==="not_found") return undefined;
    throw error;
  });
  if (!active) return <><h1>Vendas</h1><p>Escolha um espaço ao qual você tem acesso.</p></>;
  const essential=active.plan!=="pro";
<<<<<<< HEAD
  const [title,description]=openOnly?["Orçamentos em aberto","Consulte os orçamentos abertos e organize o próximo retorno."]:essential&&view==="opportunities"
=======
  const [title,description]=essential&&view==="opportunities"
>>>>>>> 71727aca6a0933c66e0afa33964c0a2e57b3e398
    ? ["Funil","Veja em que ponto está cada negociação e escolha o próximo passo."]
    : commercialLabels[view];
  return <section className="commercial-page">
    <div className="commercial-heading"><p>Seu espaço comercial</p><h1>{title}</h1><p>{description}</p></div>
    {!essential&&<nav className="commercial-nav" aria-label="Áreas comerciais">
      {Object.entries(commercialLabels).map(([key,[label]])=><Link key={key} className="button secondary" aria-current={view===key?"page":undefined} prefetch={false} href={commercialUrl(active.id,key as CommercialView)}>{label}</Link>)}
    </nav>}
<<<<<<< HEAD
    <CommercialWorkspace key={`${active.id}/${view}/${record??""}/${deal??""}/${contact??""}/${String(offer)}/${openOnly}`} organization={active.id} role={active.role} essential={essential} view={view} record={record} deal={deal} contact={contact} offer={offer} openOnly={openOnly}/>
=======
    <CommercialWorkspace key={`${active.id}/${view}/${record??""}/${deal??""}/${contact??""}/${String(offer)}`} organization={active.id} role={active.role} essential={essential} view={view} record={record} deal={deal} contact={contact} offer={offer}/>
>>>>>>> 71727aca6a0933c66e0afa33964c0a2e57b3e398
    {!essential&&view==="opportunities"&&!record&&active.role!=="viewer"&&<CommercialCrmBuilder organizationId={active.id}/>}
  </section>;
}
