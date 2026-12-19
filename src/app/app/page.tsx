import { notFound } from "next/navigation";
import { currentWorkspace } from "@/server/modules/organizations/experience";
import { z } from "@/lib/validation.mjs";
import { readStudioTodayBoard } from "@/server/modules/operations/studio-today";
import { StudioTodayWorkspace } from "@/features/operations/StudioTodayWorkspace";

export default async function Page({searchParams}:{searchParams:Promise<{organization?:string;date?:string}>}) {
  const {organization,date}=await searchParams;
  const active=await currentWorkspace(organization).catch(()=>undefined);
  if (organization&&!active) notFound();
  if (!active) return null;
  const parsedDate=z.iso.date().safeParse(date).data;
  const board=await readStudioTodayBoard(active.id,parsedDate?{date:parsedDate}:{}).catch(()=>null);
  if (!board) return <section className="sa-card"><h1>Hoje</h1>
    <p role="alert">A operação do dia está indisponível neste ambiente. Atualize a página para tentar novamente.</p>
  </section>;
  return <StudioTodayWorkspace key={`${board.organizationId}:${board.date}`} initialSnapshot={board}/>;
}
