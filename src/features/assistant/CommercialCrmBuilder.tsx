import { geminiTransport } from "@/server/modules/assistant/gemini-gateway";
import { CommercialCrmBuilderForm } from "./CommercialCrmBuilderForm";

export function CommercialCrmBuilder({ organizationId }: { organizationId: string }) {
  return <CommercialCrmBuilderForm key={organizationId} organizationId={organizationId} providerAvailable={Boolean(geminiTransport())}/>;
}
