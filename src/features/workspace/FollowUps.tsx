import Link from "next/link";
import { displayDate, followUpGroup, followUpGroups } from "@/features/crm/follow-ups";

export type FollowUp = {id:string;title:string;contact:string;next_contact:string|null;today:string;href:string;workspace?:string;stage?:string};

export function FollowUps({items,demo=false}:{items:FollowUp[];demo?:boolean}) {
  return <section aria-labelledby="follow-up-heading" id="agenda">
    <h2 id="follow-up-heading">Agenda de retornos</h2>
    <p>{demo?"Exemplos da demonstração. Experimente agendar um retorno no CRM.":"Abra um pedido para concluir ou reagendar o próximo retorno."}</p>
    <div className="sa-grid">{followUpGroups.map(group=>{
      const entries=items.filter(item=>followUpGroup(item.next_contact,item.today)===group.key)
        .sort((a,b)=>(a.next_contact??"").localeCompare(b.next_contact??"")||a.title.localeCompare(b.title,"pt-BR"));
      const label=demo&&group.key==="today"?"Retornos de hoje":demo&&group.key==="late"?"Retornos atrasados":group.title;
      return <section className="sa-card" key={group.key}><h3>{label}</h3>
        {entries.length?<ul className="sa-list">{entries.map(item=><li key={item.id}>
          <Link className="button secondary sa-compact-action" prefetch={false} href={item.href}>{item.title}</Link>
          <p>{[item.contact,item.stage,item.workspace,displayDate(item.next_contact)].filter(Boolean).join(" · ")}</p>
        </li>)}</ul>:<p>{group.empty}</p>}
      </section>;
    })}</div>
    <div className="sa-actions">
      <Link className="button secondary sa-compact-action" prefetch={false} href={demo?"/demo/crm/new":"/app/crm"}>{demo?"Experimentar no CRM":"Ver orçamentos"}</Link>
    </div>
  </section>;
}
