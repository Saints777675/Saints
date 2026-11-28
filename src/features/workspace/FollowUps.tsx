import Link from "next/link";
import { displayDate, followUpGroup, followUpGroups } from "@/features/crm/follow-ups";

export type FollowUp = {id:string;title:string;contact:string;next_contact:string|null;today:string;href:string;workspace?:string};

export function FollowUps({items,demo=false}:{items:FollowUp[];demo?:boolean}) {
  return <section aria-labelledby="follow-up-heading">
    <h2 id="follow-up-heading">Agenda de retornos</h2>
    <p>{demo?"Exemplos da demonstração. Experimente agendar um retorno no CRM.":"Abra uma oportunidade para atualizar a etapa ou marcar o próximo retorno."}</p>
    <div className="sa-grid">{followUpGroups.map(group=>{
      const entries=items.filter(item=>followUpGroup(item.next_contact,item.today)===group.key);
      return <section className="sa-card" key={group.key}><h3>{group.title}</h3>
        {entries.length?<ul className="sa-list">{entries.map(item=><li key={item.id}>
          <Link className="button secondary sa-compact-action" prefetch={false} href={item.href}>{item.title}</Link>
          <p>{item.contact}{item.workspace?" · "+item.workspace:""} · {displayDate(item.next_contact)}</p>
        </li>)}</ul>:<p>{group.empty}</p>}
      </section>;
    })}</div>
    <div className="sa-actions">
      <Link className="button secondary sa-compact-action" prefetch={false} href={demo?"/demo/crm/new":"/app/crm/new"}>{demo?"Experimentar no CRM":"Preparar um CRM para orçamentos"}</Link>
      {!demo&&<Link className="button secondary sa-compact-action" prefetch={false} href="/app/crm/saved">Abrir modelos salvos</Link>}
    </div>
  </section>;
}
