import Link from "next/link";
import { commercialUrl } from "@/features/commercial/contracts";
import { opportunityUrl, workspacePath } from "./command-catalog";
import type { essentialToday } from "./essential-today";

type Today = Awaited<ReturnType<typeof essentialToday>>;

export function FirstSteps({organization,writable,today}:{organization:string;writable:boolean;today:Today|null}) {
  const agenda=workspacePath("/app#agenda",organization);
  const start=workspacePath("/app#primeiro-orcamento",organization);
  const budgets=workspacePath("/app/sales/opportunities?status=open",organization);
  const proposals=commercialUrl(organization,"proposals");
  const returnTarget=today?.scheduledBudget??today?.openBudget;
  const steps=[
    {
      label:"Criar um orçamento", readLabel:"Ver orçamentos", record:today?.firstBudget,
      href:today?.firstBudget?opportunityUrl(organization,today.firstBudget.crm_id,today.firstBudget.id):writable?start:budgets,
    },
    {
      label:"Agendar o próximo retorno", readLabel:"Ver agenda", record:today?.scheduledBudget,
      href:returnTarget?opportunityUrl(organization,returnTarget.crm_id,returnTarget.id):writable&&today?.firstBudget===null?start:agenda,
    },
    {
      label:"Salvar a primeira proposta revisada", readLabel:"Ver propostas", record:today?.savedProposal,
      href:today?.savedProposal?commercialUrl(organization,"proposals",{id:today.savedProposal.document_id})
        :writable?commercialUrl(organization,"proposals",{new:true,deal:today?.openBudget?.id}):proposals,
    },
  ];
  const complete=steps.every(step=>Boolean(step.record));
  return <details className="sa-card workspace-first-steps" key={complete?"complete":"pending"} open={!complete}>
    <summary>{complete?"Primeiros passos concluídos":"Primeiros passos"}</summary>
    <ol className="sa-list">
      {steps.map(({label,readLabel,record,href})=>{
        const state=record===undefined?"Indisponível":record?"Concluído":"Pendente";
        const action=writable?label:readLabel;
        return <li key={label}>
          {!writable&&<span>{label}</span>}
          <Link className="button secondary sa-compact-action" prefetch={false} href={href}
            aria-label={action+". "+state}>{action}</Link>
          <span aria-hidden="true">{state}</span>
        </li>;
      })}
    </ol>
  </details>;
}
