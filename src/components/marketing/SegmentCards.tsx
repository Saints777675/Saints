import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { availableSegments } from "@/config/segments";

export function SegmentCards() {
  return <div className="segment-cards">
    {availableSegments.map(segment => <article className="preview segment-card segment-card--featured" key={segment.href} data-spotlight="" data-scroll-reveal="">
      <p className="overline overline-pill"><span className="overline-dot" aria-hidden="true"/>{segment.badge}</p>
      <h3>{segment.name}</h3>
      <p>{segment.summary}</p>
      <div className="segment-card-actions">
        <Link prefetch={false} href="/app" className="button primary button-sheen">
          Entrar <ArrowRight size={16} aria-hidden="true"/>
        </Link>
        <Link prefetch={false} href={segment.href} className="button secondary">
          Conhecer {segment.name}
        </Link>
      </div>
    </article>)}

  </div>;
}
