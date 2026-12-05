import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCommercialCsv, previewLeadCsv, serializeCommercialCsv } from "../../src/features/commercial/csv.ts";

test("CSV oferece prévia de campos mapeados, duplicatas e erros por linha",()=>{
  const csv=parseCommercialCsv('\uFEFFNome;E-mail;Empresa\r\n"Joana da Silva";joana@example.org;"Horizonte; Digital"\r\nOutra;JOANA@example.org;Horizonte\r\nRui;invalido;"Linha\nextra"');
  assert.equal(csv.ok,true);
  const result=previewLeadCsv(csv.value,{name:0,email:1,company:2});
  assert.equal(result.rows.length,1);
  assert.equal(result.rows[0].lead.company,"Horizonte; Digital");
  assert.deepEqual(result.errors.map(item=>item.line),[3,4]);
  assert.equal(parseCommercialCsv("Nome\n"+"A\n".repeat(101)).ok,false);
});

test("exportação mantém acentos, aspas e trata valores de planilha como texto",()=>{
  const csv=serializeCommercialCsv(["nome","observação"],[["João","  =2+2"],["Acme","Linha com \"aspas\""]]);
  const result=parseCommercialCsv(csv);
  assert.equal(result.ok,true);
  assert.deepEqual(result.value.rows.map(row=>row.cells),[["João","'  =2+2"],["Acme",'Linha com "aspas"']]);
});
