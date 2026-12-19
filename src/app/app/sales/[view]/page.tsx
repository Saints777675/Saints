import { notFound } from "next/navigation";
import { CommercialPage } from "@/features/commercial/CommercialPage";

type Props = {
  params: Promise<{ view: string }>;
  searchParams: Promise<{ organization?: string; id?: string; status?: string; mode?: string; page?: string; novo?: string; editar?: string }>;
};

export default async function SalesView({ params, searchParams }: Props) {
  const [{ view }, { organization, id, status, page, novo, editar }] = await Promise.all([params, searchParams]);
  if (view !== "proposals" && view !== "contacts") notFound();
  return <CommercialPage
    organization={organization}
    view={view}
    record={id}
    studioQuotes={view === "proposals" ? { status, page, novo, editar } : undefined}
  />;
}
