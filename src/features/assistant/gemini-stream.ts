export type GeminiEvent = { type: string; data: Record<string, unknown> };

export async function consumeGemini(body: ReadableStream<Uint8Array>, onEvent: (event: GeminiEvent) => void) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      pending += decoder.decode(value, { stream: true });
      if (pending.length > 100000) throw new Error("Resposta inválida da Saints IA.");
      let boundary = pending.indexOf("\n\n");
      while (boundary !== -1) {
        const [kind, json] = pending.slice(0, boundary).split("\n");
        pending = pending.slice(boundary + 2);
        if (kind?.startsWith("event: ") && json?.startsWith("data: ")) {
          onEvent({ type: kind.slice(7), data: JSON.parse(json.slice(6)) });
        }
        boundary = pending.indexOf("\n\n");
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
