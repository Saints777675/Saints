import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("tokens CSS correspondem à paleta da Saints sem depender de estilos inline", () => {
  const palette = JSON.parse(readFileSync(new URL("../../src/styles/palette.json", import.meta.url), "utf8"));
  const css = readFileSync(new URL("../../src/styles/foundation.css", import.meta.url), "utf8");
  const root = css.match(/:root\s*\{([^}]+)\}/)?.[1];
  assert.ok(root, "Bloco :root ausente no CSS base");
  for (const [name, value] of Object.entries(palette)) {
    assert.match(root, new RegExp(`--${name}\\s*:\\s*${value}\\s*;`, "i"));
  }
});
