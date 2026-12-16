import "server-only";
import { parseSiteOrigin } from "@/config/environment";
import type { ProspectLink, ProspectSource, ProspectValues } from "@/features/commercial/prospect-preview";
import { workspaceDate } from "@/features/crm/follow-ups";

interface ProspectImportResult {
  values: Partial<ProspectValues>;
  source?: ProspectSource;
  consultedOn?: string;
}

type ProspectImport = (link: ProspectLink) => Promise<ProspectImportResult>;

const simulateImport: ProspectImport = async link => ({
  source: link.source,
  consultedOn: workspaceDate(),
  values: {
    business_name: "Empresa fictícia do simulador",
    services: "Instalação e manutenção de exemplo",
    ...(link.source === "maps" ? { address: "Rua de Exemplo, 100" } : {}),
  },
});

function loopbackOrigin(value?: string) {
  const origin = parseSiteOrigin(value);
  return origin && ["127.0.0.1", "localhost", "[::1]"].includes(new URL(origin).hostname) ? origin : undefined;
}

export function prospectSimulationProvider() {
  if (process.env.SITE_ENVIRONMENT !== "local" || !loopbackOrigin(process.env.SITE_URL)) return;
  return loopbackOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL);
}

export async function importProspect(link: ProspectLink, canRecordSimulation: boolean) {
  const transport = process.env.SAINTS_PROSPECT_IMPORT;
  if (!prospectSimulationProvider() || !["simulated", "simulated-unavailable"].includes(transport ?? "")) {
    return { state: "disabled" as const, values: {} as Partial<ProspectValues>, consultedOn: null };
  }
  try {
    if (transport === "simulated-unavailable" || !canRecordSimulation) throw new Error("Simulação indisponível");
    const result = await simulateImport(link);
    return { state: "simulated" as const, values: result.values, consultedOn: result.consultedOn ?? null };
  } catch {
    return { state: "unavailable" as const, values: {} as Partial<ProspectValues>, consultedOn: null };
  }
}
