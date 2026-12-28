import assert from "node:assert/strict";
import { test } from "node:test";
import {
  digitsOnly,
  normalizeCompactSearch,
  normalizeSearchText,
  searchAutomotiveRecords,
} from "../../src/features/workspace/studio-search.ts";

const contacts = [
  { id: "c1", name: "Rafael Mendes", phone: "(27) 99799-5181" },
  { id: "c2", name: "Camila Rocha", phone: "27998123456" },
  { id: "c3", name: "José da Silva", phone: "27999441122" },
];

const vehicles = [
  { id: "v1", contact_id: "c1", identifier: "ABC4D21", brand: "BMW", model: "320i", color: "Preto Safira", year: 2023 },
  { id: "v2", contact_id: "c2", identifier: "XYZ-9K88", brand: "Porsche", model: "Macan", color: "Cinza Giz", year: 2024 },
  { id: "v3", contact_id: "c3", identifier: "JKL2M10", brand: "Audi", model: "Q3", color: "Prata Florete", year: 2022 },
];

const quotes = [
  {
    id: "q1",
    title: "Polimento Técnico + Vitrificação 9H · BMW 320i",
    contact_id: "c1",
    client_name: "Rafael Mendes",
    vehicle: { brand: "BMW", model: "320i", plate: "ABC4D21" },
  },
  {
    id: "q2",
    title: "PPF Frontal Completo · Porsche Macan",
    contact_id: "c2",
    client_name: "Camila Rocha",
    vehicle: { brand: "Porsche", model: "Macan", plate: "XYZ9K88" },
  },
];

test("helpers de normalização removem acentos, ligaduras NFKD, hífens e preservam dígitos", () => {
  assert.equal(normalizeSearchText("  Vitrificação   Cerâmica  "), "vitrificacao ceramica");
  assert.equal(normalizeSearchText("Vitri\uFB01cação"), "vitrificacao");
  assert.equal(normalizeCompactSearch("ABC-4D21"), "abc4d21");
  assert.equal(normalizeCompactSearch("abc 4d-21"), "abc4d21");
  assert.equal(digitsOnly("+55 (27) 99799-5181"), "5527997995181");
});

test("busca com ligadura Unicode (NFKD) encontra registro correspondente", () => {
  const result = searchAutomotiveRecords({
    term: "Vitri\uFB01cação",
    kind: "quote",
    page: 0,
    contacts,
    vehicles,
    quotes,
  });
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].resource_id, "q1");
});

test("busca por placa com e sem hífen encontra veículo e orçamento vinculados", () => {
  for (const term of ["ABC-4D21", "ABC4D21", "abc-4d21", "4d21"]) {
    const result = searchAutomotiveRecords({ term, kind: "all", page: 0, contacts, vehicles, quotes });
    const kinds = result.items.map((item) => item.kind);
    assert.ok(kinds.includes("vehicle"), `esperava veículo para ${term}`);
    assert.ok(kinds.includes("quote"), `esperava orçamento para ${term}`);

    const vehicle = result.items.find((item) => item.kind === "vehicle");
    assert.equal(vehicle?.resource_id, "v1");
    assert.equal(vehicle?.model_id, "c1");
    assert.match(vehicle?.title ?? "", /BMW 320i/);

    const quote = result.items.find((item) => item.kind === "quote");
    assert.equal(quote?.resource_id, "q1");
    assert.equal(quote?.model_id, null);
  }

  // Placa armazenada com hífen também é encontrada sem hífen
  const porsche = searchAutomotiveRecords({ term: "XYZ9K88", kind: "vehicle", page: 0, contacts, vehicles, quotes });
  assert.equal(porsche.items.length, 1);
  assert.equal(porsche.items[0].resource_id, "v2");
  assert.equal(porsche.items[0].model_id, "c2");
});

test("busca por cliente (sem acento e telefone), veículo e orçamento respeita filtros de tipo", () => {
  const byName = searchAutomotiveRecords({ term: "Jose", kind: "customer", page: 0, contacts, vehicles, quotes });
  assert.equal(byName.items.length, 1);
  assert.equal(byName.items[0].kind, "customer");
  assert.equal(byName.items[0].resource_id, "c3");

  const byPhone = searchAutomotiveRecords({ term: "99799", kind: "customer", page: 0, contacts, vehicles, quotes });
  assert.equal(byPhone.items.length, 1);
  assert.equal(byPhone.items[0].resource_id, "c1");

  const shortDigits = searchAutomotiveRecords({ term: "99", kind: "customer", page: 0, contacts, vehicles, quotes });
  assert.equal(shortDigits.items.length, 0);

  const byModel = searchAutomotiveRecords({ term: "Porsche Macan", kind: "vehicle", page: 0, contacts, vehicles, quotes });
  assert.equal(byModel.items.length, 1);
  assert.equal(byModel.items[0].resource_id, "v2");

  const byColor = searchAutomotiveRecords({ term: "Cinza Giz", kind: "vehicle", page: 0, contacts, vehicles, quotes });
  assert.equal(byColor.items.length, 1);
  assert.equal(byColor.items[0].resource_id, "v2");

  const byQuote = searchAutomotiveRecords({ term: "PPF Frontal", kind: "quote", page: 0, contacts, vehicles, quotes });
  assert.equal(byQuote.items.length, 1);
  assert.equal(byQuote.items[0].resource_id, "q2");
});

test("consultas vazias ou apenas pontuação retornam lista vazia", () => {
  for (const term of ["", "   ", "--", "---", "a"]) {
    const res = searchAutomotiveRecords({ term, kind: "all", page: 0, contacts, vehicles, quotes });
    assert.deepEqual(res, { items: [], hasMore: false });
  }
});

test("ordenação determinística prioriza correspondência exata antes de prefixo e substring e suporta paginação", () => {
  const rankedContacts = [
    { id: "sub", name: "Oficina Alfa Beta", phone: null },
    { id: "pre", name: "Alfa Lavagem", phone: null },
    { id: "exact", name: "Alfa", phone: null },
  ];
  const ranked = searchAutomotiveRecords({ term: "Alfa", kind: "customer", page: 0, contacts: rankedContacts, vehicles: [], quotes: [] });
  assert.deepEqual(ranked.items.map((item) => item.resource_id), ["exact", "pre", "sub"]);

  const manyContacts = Array.from({ length: 15 }, (_, index) => ({
    id: `m-${String(index + 1).padStart(2, "0")}`,
    name: `Cliente Detailing ${String(index + 1).padStart(2, "0")}`,
    phone: null,
  }));
  const page0 = searchAutomotiveRecords({ term: "Detailing", kind: "customer", page: 0, contacts: manyContacts, vehicles: [], quotes: [] });
  assert.equal(page0.items.length, 12);
  assert.equal(page0.hasMore, true);

  const page1 = searchAutomotiveRecords({ term: "Detailing", kind: "customer", page: 1, contacts: manyContacts, vehicles: [], quotes: [] });
  assert.equal(page1.items.length, 3);
  assert.equal(page1.hasMore, false);
});
