import assert from "node:assert/strict";
import { test } from "node:test";
import { consumeGemini } from "../../src/features/assistant/gemini-stream.ts";

test("reconstrói eventos SSE e caracteres UTF-8 divididos entre blocos", async () => {
  const bytes = new TextEncoder().encode('event: delta\ndata: {"text":"Olá"}\n\nevent: done\ndata: {"conversation_id":null}\n\n');
  const source = new ReadableStream({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    },
  });
  const seen = [];
  await consumeGemini(source, event => seen.push(event));
  assert.deepEqual(seen, [
    { type: "delta", data: { text: "Olá" } },
    { type: "done", data: { conversation_id: null } },
  ]);
});
