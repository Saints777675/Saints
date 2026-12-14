import { notFound } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { currentWorkspace } from "@/server/modules/organizations/experience";
import { supportSimulationEnabled } from "@/server/modules/support/service";
import { SupportInbox } from "./SupportInbox";

export async function SupportSection({organization, conversationId}: {organization?: string; conversationId?: string}) {
  const [identity, active] = await Promise.all([requireUser(), currentWorkspace(organization).catch(() => undefined)]);
  if (organization && !active) notFound();
  if (!active) return <><h1>Atendimento</h1><p>Escolha um workspace para abrir a fila de atendimento.</p></>;
  return <SupportInbox key={active.id} organizationId={active.id} userId={identity.user.id}
    canOperate={active.role !== "viewer"} canManage={active.role === "owner" || active.role === "admin"}
    simulated={supportSimulationEnabled()} timeZone={active.timeZone}
    initialConversationId={z.uuid().safeParse(conversationId).data}/>;
}
