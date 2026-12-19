import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { availableSegments, segments } from "@/config/segments";

export function SegmentCards({openAccess = true}: {openAccess?: boolean}) {
  const upcoming = segments.filter(segment => segment.status === "em breve");
  return <div className="segment-cards">
    {availableSegments.map(segment => <article className="preview segment-card" key={segment.href}>
      <p className="overline">{segment.badge}</p>
      <h3>{segment.name}</h3>
      <p>{segment.summary}</p>
      <div className="segment-card-actions">
        {openAccess ? <>
          <Link prefetch={false} href="/app" className="button primary">
            Abrir painel <ArrowRight size={16} aria-hidden="true"/>
          </Link>
          <Link prefetch={false} href={segment.href} className="button secondary">
            Conhecer {segment.name}
          </Link>
        </> : <>
          <Link prefetch={false} href={segment.href} className="button secondary">
            Conhecer {segment.name} <ArrowRight size={16} aria-hidden="true"/>
          </Link>
          <Link prefetch={false} href="/register" className="button primary">
            Criar conta
          </Link>
          <Link prefetch={false} href="/login" className="button secondary">
            Entrar
          </Link>
        </>}
      </div>
    </article>)}
    <aside className="segment-card segment-upcoming">
      <p className="overline">Em expansão</p>
      <h3>Próximos segmentos</h3>
      {upcoming.length > 0
        ? <ul>{upcoming.map(segment => <li key={segment.href}>{segment.name}</li>)}</ul>
        : <p>Novos segmentos da Saints serão publicados aqui à medida que forem lançados.</p>}
    </aside>
  </div>;
}
