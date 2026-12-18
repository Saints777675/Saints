import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { availableSegments, segments } from "@/config/segments";

export function SegmentCards() {
  const upcoming = segments.filter(segment => segment.status === "em breve");
  return <div className="segment-cards">
    {availableSegments.map(segment => <article className="preview segment-card" key={segment.href}>
      <p className="overline">{segment.status === "piloto" ? "Piloto" : "Lançado"}</p>
      <h3>{segment.name}</h3>
      <p>{segment.summary}</p>
      <Link prefetch={false} href={segment.href} className="button secondary">
        Conhecer {segment.name} <ArrowRight size={16} aria-hidden="true"/>
      </Link>
    </article>)}
    <aside className="segment-card segment-upcoming">
      <h3>Próximos segmentos</h3>
      {upcoming.length > 0
        ? <ul>{upcoming.map(segment => <li key={segment.href}>{segment.name}</li>)}</ul>
        : <p>Novos segmentos serão apresentados aqui.</p>}
    </aside>
  </div>;
}
