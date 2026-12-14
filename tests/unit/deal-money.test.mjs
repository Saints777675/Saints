import assert from "node:assert/strict";
import test from "node:test";
import { dealAmountInput, formatDealAmount, parseDealAmount } from "../../src/features/commercial/deal-money.ts";

test("valores do Kanban aceitam centavos em português e preservam zero e campo vazio",()=>{
  assert.equal(parseDealAmount("1.490,05"),149005);
  assert.equal(parseDealAmount("1.490"),149000);
  assert.equal(parseDealAmount(" 1490.5 "),149050);
  assert.equal(parseDealAmount("0"),0);
  assert.equal(parseDealAmount(""),null);
  assert.equal(dealAmountInput(0),"0,00");
  assert.match(formatDealAmount(149005),/R\$\s1\.490,05/u);
});

test("valores do Kanban rejeitam formato incompleto, negativos e acima do limite",()=>{
  for (const value of ["-50","1,234","20.00,00","1e3","10000000,00","1,","12 reais"]) {
    assert.equal(parseDealAmount(value),undefined,value);
  }
  assert.equal(parseDealAmount("9.999.999,99"),999999999);
});
