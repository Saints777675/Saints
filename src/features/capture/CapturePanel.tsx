"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/controls";
import type { CapturePageInfo } from "@/server/modules/organizations/capture";
import { changeCapturePage } from "./actions";
import { capturePrefix } from "./contracts";

type Props = {
  organization: string; page: CapturePageInfo | null; profileRevision?: number; whatsapp?: string;
  editable: boolean; totals: { visits: number; whatsapp_clicks: number } | null; metricsAvailable: boolean;
};

export function CapturePanel({ organization, page, profileRevision, whatsapp, editable, totals, metricsAvailable }: Props) {
  const current = profileRevision !== undefined && page?.approved_revision === profileRevision;
  const online = page?.status === "published";
  const status = online ? "Publicada" : page?.status === "withdrawn" ? "Retirada" : current ? "Aprovada" : "Rascunho";
  const [message, action, busy] = useActionState(changeCapturePage.bind(null, organization, page?.revision ?? 0, profileRevision ?? 1), "");
  const revision = page?.revision;
  const previousRevision = useRef(revision);
  const pageStatus = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (revision !== previousRevision.current && message && document.activeElement === document.body) {
      pageStatus.current?.focus();
    }
    previousRevision.current = revision;
  }, [revision, message]);
  const preview = "/app/settings/workspace/capture-preview?" + new URLSearchParams({ organization });
  const publicLink = page?.slug ? capturePrefix + page.slug : "";

  return <section className="sa-card" aria-label="Página Expressa">
    <h2>Página Expressa</h2>
    <p ref={pageStatus} tabIndex={-1}>Estado da página <strong>{status}</strong></p>
    {online && page.published_revision !== profileRevision && <p>O endereço público continua exibindo a versão publicada. Há alterações em Minha Empresa.</p>}
    {profileRevision !== undefined && !whatsapp && <p>Salve um número internacional de WhatsApp para publicar.</p>}
    {profileRevision === undefined && <p>Salve os dados do negócio para preparar a página.</p>}
    <div className="sa-actions">
      {profileRevision !== undefined && <Link className="button secondary" prefetch={false} href={preview}>Visualizar prévia privada</Link>}
      {online && publicLink && <Link className="button secondary" prefetch={false} href={publicLink} target="_blank" rel="noopener noreferrer">Abrir página pública</Link>}
    </div>
    {editable && <form action={action} className="sa-actions">
      {profileRevision !== undefined && !current && <Button type="submit" variant="secondary" name="operation" value="approve" disabled={busy}>Aprovar dados da página</Button>}
      {current && (!online || page.published_revision !== profileRevision) && <Button type="submit" name="operation" value="publish" disabled={busy || !whatsapp}>Publicar página</Button>}
      {online && <Button type="submit" variant="secondary" name="operation" value="withdraw" disabled={busy}>Retirar do ar</Button>}
    </form>}
    {message && <p role="status">{message}</p>}
    {totals && <dl>
      <dt>Visitas</dt><dd>{totals.visits}</dd>
      <dt>Cliques no WhatsApp</dt><dd>{totals.whatsapp_clicks}</dd>
    </dl>}
    {!totals && <p>Não foi possível carregar os totais no momento.</p>}
    {!metricsAvailable && <p>A medição está indisponível neste ambiente.</p>}
  </section>;
}
