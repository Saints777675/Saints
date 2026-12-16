import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CapturePage } from "@/features/capture/CapturePage";
import { publishedCapture } from "@/server/modules/organizations/capture";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Página da empresa", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const profile = await publishedCapture(slug);
  if (!profile) notFound();
  return <CapturePage profile={profile} slug={slug}/>;
}
