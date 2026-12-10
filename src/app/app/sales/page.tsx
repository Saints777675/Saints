import { redirect } from "next/navigation";

export default async function SalesPage({searchParams}:{searchParams:Promise<Record<string, string | string[] | undefined>>}) {
  const filters = new URLSearchParams();
  for (const [key, values] of Object.entries(await searchParams)) {
    for (const value of [values].flat()) {
      if (value !== undefined) filters.append(key, value);
    }
  }
  const query = filters.toString();
  redirect(`/app/sales/leads${query ? `?${query}` : ""}`);
}
