import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "@/lib/validation.mjs";
import { currentWorkspace } from "@/server/modules/organizations/experience";
import { ApiError } from "@/server/core/api";
import {
  readAgendaBoard,
  readAgendaFormOptions,
  readAgendaPrefillFromQuote,
} from "@/server/modules/agenda/reservations";
import { workspacePath } from "@/features/workspace/command-catalog";
import {
  agendaViewSchema,
  type AgendaFormOptions,
  type AgendaQuotePrefill,
} from "@/features/agenda/agenda-contract";
import { AgendaWorkspace } from "@/features/agenda/AgendaWorkspace";

type AgendaSearchParams = {
  organization?: string;
  view?: string;
  date?: string;
  box?: string;
  resourceId?: string;
  sunday?: string;
  includeSunday?: string;
  novo?: string;
  quote?: string;
  quoteId?: string;
  reservationId?: string;
};

export default async function AgendaPage({
  searchParams,
}: {
  searchParams: Promise<AgendaSearchParams>;
}) {
  const params = await searchParams;
  const active = await currentWorkspace(params.organization).catch(() => undefined);
  if (params.organization && !active) notFound();

  if (!active) {
    return (
      <section className="sa-card">
        <h1>Agenda</h1>
        <p>Selecione um workspace para acessar a agenda.</p>
      </section>
    );
  }

  if (active.segment !== "estetica_automotiva") {
    return (
      <section className="sa-card">
        <h1>Agenda por box</h1>
        <p>A agenda operacional por box faz parte dos estúdios de Estética Automotiva.</p>
        <div className="sa-actions">
          <Link prefetch={false} className="button secondary" href={workspacePath("/app", active.id)}>
            Voltar para Hoje
          </Link>
        </div>
      </section>
    );
  }

  const parsedView = agendaViewSchema.safeParse(params.view).data ?? "day";
  const parsedDate = z.iso.date().safeParse(params.date).data;
  const includeSunday = params.sunday === "1" || params.includeSunday === "1" || params.includeSunday === "true";
  const parsedBox = z.uuid().safeParse(params.box ?? params.resourceId).data;
  const quoteParam = params.quote ?? params.quoteId;

  const emptyOptions: AgendaFormOptions = {
    resources: [],
    services: [],
    contacts: [],
    approvedQuotes: [],
  };

  let prefillQuote: AgendaQuotePrefill | null = null;
  let quotePrefillError = "";

  const [board, rawOptions] = await Promise.all([
    readAgendaBoard(active.id, {
      view: parsedView,
      ...(parsedDate ? { date: parsedDate } : {}),
      ...(parsedBox ? { resourceId: parsedBox } : {}),
      includeSunday,
    }).catch(() => null),
    readAgendaFormOptions(active.id).catch(() => emptyOptions),
    quoteParam
      ? readAgendaPrefillFromQuote(active.id, quoteParam)
          .then(result => {
            prefillQuote = result;
          })
          .catch(error => {
            quotePrefillError =
              error instanceof ApiError
                ? error.message
                : "Não foi possível carregar o orçamento selecionado para reserva.";
          })
      : Promise.resolve(),
  ]);

  if (!board) {
    return (
      <section className="sa-card">
        <h1>Agenda</h1>
        <p role="alert">A agenda por box está indisponível neste ambiente. Atualize a página para tentar novamente.</p>
      </section>
    );
  }

  const options: AgendaFormOptions = board.canWrite
    ? rawOptions
    : { ...emptyOptions, resources: board.resources };
  if (!board.canWrite) {
    prefillQuote = null;
    quotePrefillError = "";
  }

  return (
    <AgendaWorkspace
      key={`${board.organizationId}:${quoteParam ?? ""}:${params.novo ?? ""}`}
      initialSnapshot={board}
      initialOptions={options}
      initialPrefillQuote={prefillQuote}
      initialOpenCreate={params.novo === "1"}
      initialReservationId={params.reservationId}
      quotePrefillError={quotePrefillError || undefined}
    />
  );
}
