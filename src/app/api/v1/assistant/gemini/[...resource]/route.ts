import { forwardGemini } from "@/server/modules/assistant/gemini-gateway";

async function handler(request: Request, { params }: RouteContext<"/api/v1/assistant/gemini/[...resource]">) {
  return forwardGemini(request, (await params).resource);
}

export { handler as GET, handler as POST, handler as PATCH, handler as DELETE };
