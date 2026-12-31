import assert from "node:assert/strict";
import { register } from "node:module";
import { test } from "node:test";

const loaderSource = `
export async function resolve(specifier, context, nextResolve) {
  if (specifier === "server-only") {
    return { url: "data:text/javascript,export default {};", shortCircuit: true };
  }
  if (specifier === "./api" && context.parentURL?.endsWith("/src/server/core/rate-limit.ts")) {
    return {
      url: "data:text/javascript,export class ApiError extends Error { constructor(code) { super(code); this.code = code; } }",
      shortCircuit: true,
    };
  }
  return nextResolve(specifier, context);
}
`;
register(`data:text/javascript,${encodeURIComponent(loaderSource)}`);

const { minuteLimit } = await import("../../src/server/core/rate-limit.ts");

test("minuteLimit bloqueia a chave que excede o máximo sem bloquear outra chave", () => {
  const limit = minuteLimit(2);
  limit("token-a");
  limit("token-a");
  assert.throws(
    () => limit("token-a"),
    error => error?.code === "rate_limited",
  );
  assert.doesNotThrow(() => limit("token-b"));
});

test("minuteLimit faz eviction da chave mais antiga ao atingir 1000 entradas sem DoS global", () => {
  const limit = minuteLimit(5);
  for (let i = 0; i < 1005; i++) {
    assert.doesNotThrow(() => limit(`key-${i}`));
  }
  assert.doesNotThrow(() => limit("legit-new-user"));
});
