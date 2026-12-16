import { requestAiSimulator } from "@/server/modules/assistant/gemini-gateway";

export async function POST(request: Request, { params }: { params: Promise<{ organizationId: string }> }) {
  const { organizationId } = await params;
  return requestAiSimulator(request, organizationId);
}
