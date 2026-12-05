import assert from "node:assert/strict";
import { test } from "node:test";
import { createCommercialPdf, safeCommercialLogo } from "../../src/features/commercial/document-pdf.ts";

test("o PDF comercial cria páginas e referências válidas com texto em português", async () => {
  const pdf = createCommercialPdf([
    {size:16,text:"Proposta de criação (versão 1)"},
    {text:Array.from({length:70},(_,index)=>`Item ${index+1} · descrição dos serviços.`).join("\n")},
  ]);
  const output = await pdf.text();
  assert.equal(pdf.type,"application/pdf");
  assert.match(output,/^%PDF-1\.4/);
  assert.match(output,/\/Count 2 /);
  assert.ok(output.includes(String.raw`Proposta de cria\347\343o \050vers\343o 1\051`));
  const offset = Number(/startxref\n(\d+)/.exec(output)?.[1]);
  assert.equal(output.slice(offset, offset+4),"xref");
  const xref = output.slice(offset).split("\n").slice(3,11);
  for (const [index, row] of xref.entries()) {
    const position=Number(row.slice(0,10));
    assert.ok(output.slice(position).startsWith(`${index+1} 0 obj\n`));
  }
});

test("logotipos de documento aceitam somente PNG e JPEG incorporados e limitados", () => {
  const png="iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=";
  assert.ok(safeCommercialLogo(`data:image/png;base64,${png}`));
  assert.equal(safeCommercialLogo("data:image/jpeg;base64,eA=="), false);
  assert.equal(safeCommercialLogo("https://example.com/logo.png"), false);
  assert.equal(safeCommercialLogo("data:image/svg+xml;base64,eA=="), false);
  assert.equal(safeCommercialLogo(`data:image/png;base64,${"a".repeat(12001)}`), false);
});
