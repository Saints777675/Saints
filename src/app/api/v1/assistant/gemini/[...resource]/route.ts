import { forwardGemini } from "@/server/modules/assistant/gemini-gateway";

async function handler(request: Request, { params }: { params: Promise<{ resource: string[] }> }) {
  return forwardGemini(request, (await params).resource);
}

export { handler as GET, handler as POST, handler as PATCH, handler as DELETE };
