import { FollowUpControls } from "@/features/crm/FollowUpControls";
import Link from "next/link";
import { displayDate, followUpGroup, followUpGroups } from "@/features/crm/follow-ups";

export type FollowUp = {id:string;title:string;contact:string;next_contact:string|null;today:string;href:string;workspace?:string;stage?:string;controls?:{org:string;model:string;revision:number;request:string}};

<<<<<<< HEAD
export function FollowUps({items,demo=false,essential=false,partialError=false,budgetsHref="/app/crm"}:{items:FollowUp[];demo?:boolean;essential?:boolean;partialError?:boolean;budgetsHref?:string}) {
  return <section aria-labelledby="follow-up-heading" id="agenda" tabIndex={demo?undefined:-1}>
    <h2 id="follow-up-heading">Agenda de retornos</h2>
  <p>{demo?"Exemplos da demonstração. Experimente agendar um retorno no CRM.":"Conclua ou reagende um retorno na lista. Abra o orçamento para consultar o histórico."}</p>
=======
export function FollowUps({items,demo=false,essential=false,partialError=false}:{items:FollowUp[];demo?:boolean;essential?:boolean;partialError?:boolean}) {
  return <section aria-labelledby="follow-up-heading" id="agenda">
    <h2 id="follow-up-heading">Agenda de retornos</h2>
    <p>{demo?"Exemplos da demonstração. Experimente agendar um retorno no CRM.":"Conclua ou reagende um retorno na lista. Abra o pedido para consultar o histórico."}</p>
>>>>>>> 71727aca6a0933c66e0afa33964c0a2e57b3e398
    {partialError&&<p role="status">Parte da agenda está indisponível. Atualize a página para tentar novamente.</p>}
    <div className="sa-grid">{(essential?followUpGroups.slice(0,2):followUpGroups).map(group=>{
      const entries=items.filter(item=>followUpGroup(item.next_contact,item.today)===group.key)
        .sort((a,b)=>(a.next_contact??"").localeCompare(b.next_contact??"")||a.title.localeCompare(b.title,"pt-BR"));
      const label=(demo||essential)&&group.key==="today"?"Retornos de hoje":(demo||essential)&&group.key==="late"?"Retornos atrasados":group.title;
      return <section className="sa-card" key={group.key}><h3>{label}</h3>
        {entries.length?<ul className="sa-list">{entries.map(item=><li key={item.id}>
          <Link className="button secondary sa-compact-action" prefetch={false} href={item.href}>{item.title}</Link>
          <p>{[item.contact,item.stage,item.workspace,displayDate(item.next_contact)].filter(Boolean).join(" · ")}</p>
          {item.controls&&<FollowUpControls {...item.controls} id={item.id} closed={false} agenda/>}
        </li>)}</ul>:<p>{essential&&group.key==="today"?"Nenhum retorno hoje.":group.empty}</p>}
      </section>;
    })}</div>
    {!essential&&<div className="sa-actions">
<<<<<<< HEAD
      <Link className="button secondary sa-compact-action" prefetch={false} href={demo?"/demo/crm/new":budgetsHref}>{demo?"Experimentar no CRM":"Ver orçamentos"}</Link>
=======
      <Link className="button secondary sa-compact-action" prefetch={false} href={demo?"/demo/crm/new":"/app/crm"}>{demo?"Experimentar no CRM":"Ver orçamentos"}</Link>
>>>>>>> 71727aca6a0933c66e0afa33964c0a2e57b3e398
    </div>}
  </section>;
}
