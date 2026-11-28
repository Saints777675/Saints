import { brand } from "@/config/brand";
export function Signature() {
  return <span className="signature"><span className="mark" aria-hidden="true"><i/><i/></span>{brand.name}</span>;
}
