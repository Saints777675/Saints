import Image from "next/image";
import { brand } from "@/config/brand";

export function Signature({ chromeMark = false, symbolOnly = false }: { chromeMark?: boolean; symbolOnly?: boolean }) {
  return <span className="signature">
    {chromeMark
      ? <Image className="signature-image" src={brand.landingMark} alt="" width={64} height={54} unoptimized/>
      : <span className="mark" aria-hidden="true"><i/><i/></span>}
    {!symbolOnly && brand.name}
  </span>;
}
