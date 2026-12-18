import Link from "next/link";
import { PublicFrame } from "@/components/layout/PublicFrame";

export default function Forbidden() {
  return <PublicFrame title="Acesso restrito">
    <p>Você não tem permissão para abrir esta página.</p>
    <Link className="button secondary" href="/app" prefetch={false}>Voltar para Hoje</Link>
  </PublicFrame>;
}
