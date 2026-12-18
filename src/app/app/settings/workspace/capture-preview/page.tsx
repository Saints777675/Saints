import type { Metadata } from "next";
import Link from "next/link";
import { forbidden, notFound, redirect } from "next/navigation";
import { CapturePage } from "@/features/capture/CapturePage";
import { ApiError } from "@/server/core/api";
import { draftCapture } from "@/server/modules/organizations/capture";

export const metadata: Metadata = { title: "Prévia privada · Página Expressa", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ organization?: string }> }) {
  const { organization } = await searchParams;
  if (typeof organization !== "string") notFound();
  const draft = await draftCapture(organization).catch(error => {
    if (error instanceof ApiError && error.code === "unauthenticated") redirect("/login");
    if (error instanceof ApiError && error.code === "forbidden") forbidden();
    if (error instanceof ApiError && ["invalid", "not_found"].includes(error.code)) notFound();
    throw error;
  });
  if (!draft) notFound();
  return <>
    <p>Prévia privada dos dados salvos. Alterações nesta prévia só aparecem no endereço público após aprovação e publicação.</p>
    <CapturePage profile={draft}/>
    <Link className="button secondary" prefetch={false} href={"/app/settings/workspace?" + new URLSearchParams({ organization })}>Voltar para Minha Empresa</Link>
  </>;
}
