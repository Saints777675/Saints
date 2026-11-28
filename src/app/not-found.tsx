import Link from "next/link";
import { PublicFrame } from "@/components/layout/PublicFrame";
export default function NotFound(){
  return <PublicFrame title="Página não encontrada">
    <p>Confira o endereço ou volte a uma área da Saints.</p>
    <div className="sa-links"><Link prefetch={false} href="/">Início</Link><Link prefetch={false} href="/demo">Demonstração</Link></div>
  </PublicFrame>;
}
