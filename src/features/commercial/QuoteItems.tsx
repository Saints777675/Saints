import { formatDealAmount } from "./deal-money";
import type { PublicStudioQuote } from "./studio-quote-contract";

export function QuoteItems({lines}:{lines:PublicStudioQuote["lines"]}) {
  return <ul className="quote-items" role="list">{lines.map((item,index)=><li key={index}>
    <div><strong>{item.name}</strong>{item.description&&<p>{item.description}</p>}
      <small>{item.quantity} × {formatDealAmount(item.unit_cents)}</small></div>
    <strong>{formatDealAmount(item.quantity*item.unit_cents)}</strong>
  </li>)}</ul>;
}
