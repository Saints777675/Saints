import Link from "next/link";
import { PublicFrame } from "@/components/layout/PublicFrame";
import { isDemoMode } from "@/config/site";

export const dynamic = "force-dynamic";

export default function NotFound() {
  return <PublicFrame title="Página não encontrada">
    <p>Confira o endereço ou volte a uma área da Saints.</p>
    <div className="sa-links">
      <Link prefetch={false} href="/">Início</Link>
      <Link prefetch={false} href={isDemoMode() ? "/app" : "/login"}>Entrar</Link>
    </div>
  </PublicFrame>;
}
