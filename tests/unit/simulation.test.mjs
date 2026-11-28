import assert from "node:assert/strict";
import { test } from "node:test";
import { simulateLocally,classifyDocument } from "../../src/features/operations/simulation.ts";

test("simula ações autorizadas e respeita a condição do campo",()=>{
  const flow={trigger:"Novo lead",action:"Criar registro no CRM",field:"",condition:"field_present"};
  assert.equal(simulateLocally(flow).applied,false);
  assert.equal(simulateLocally({...flow,field:"Contato fictício"}).applied,true);
  assert.throws(()=>simulateLocally({...flow,action:"Enviar e-mail externo"}));
  assert.throws(()=>simulateLocally({...flow,field:"a".repeat(81)}));
});
test("classifica títulos locais sem receber arquivos",()=>{
  assert.equal(classifyDocument("Orçamento para revisão"),"Comercial");
  assert.throws(()=>classifyDocument("  "));
});
