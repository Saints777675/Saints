import assert from "node:assert/strict";
import { register } from "node:module";
import { test } from "node:test";

const srcRoot = new URL("../../src/", import.meta.url).href;
const loaderSource = `
const srcRoot = ${JSON.stringify(srcRoot)};
export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    const suffix = /\\.(?:ts|tsx|mjs|js)$/.test(specifier) ? "" : ".ts";
    return nextResolve(srcRoot + specifier.slice(2) + suffix, context);
  }
  if (
    context.parentURL &&
    context.parentURL.includes("/src/") &&
    (specifier.startsWith("./") || specifier.startsWith("../")) &&
    !/\\.(?:ts|tsx|mjs|js)$/.test(specifier)
  ) {
    return nextResolve(specifier + ".ts", context);
  }
  return nextResolve(specifier, context);
}
`;

register(`data:text/javascript,${encodeURIComponent(loaderSource)}`);

const {
  resolveServicePriceCents,
  studioServiceInput,
  vehicleSizeLabels,
  vehicleSizes,
} = await import("../../src/features/workspace/catalog-contract.ts");
const {
  approvedQuoteReceipt,
  publicStudioQuote,
} = await import("../../src/features/commercial/studio-quote-contract.ts");
const { pixKey } = await import("../../src/features/workspace/business-profile.ts");

const baseService = {
  name: "Polimento + Vitrificação 9H",
  duration_value: 2,
  duration_unit: "days",
  base_price_cents: 180000,
};

const sizePriceFields = [
  "price_hatch_cents",
  "price_sedan_cents",
  "price_suv_cents",
  "price_picape_cents",
];

test("studioServiceInput aceita centavos inteiros por porte, pacotes e omissões retrocompatíveis", () => {
  assert.deepEqual([...vehicleSizes], ["hatch", "sedan", "suv", "picape"]);
  assert.deepEqual(vehicleSizeLabels, {
    hatch: "Hatch",
    sedan: "Sedan",
    suv: "SUV",
    picape: "Picape",
  });

  // Chamadas legadas sem novos campos preservam opcionais como undefined
  const legacy = studioServiceInput.parse(baseService);
  assert.equal(legacy.base_price_cents, 180000);
  assert.equal(legacy.is_package, undefined);
  assert.equal(legacy.package_items, undefined);
  for (const field of sizePriceFields) {
    assert.equal(legacy[field], undefined);
  }

  // Pacote completo com preços por porte nos limites 0 e 999999999 e nulos explícitos
  const full = studioServiceInput.parse({
    ...baseService,
    base_price_cents: 0,
    is_package: true,
    package_items: "  Lavagem descontaminante + Polimento técnico + Vitrificação 9H  ",
    price_hatch_cents: 165000,
    price_sedan_cents: 185000,
    price_suv_cents: 999999999,
    price_picape_cents: null,
  });
  assert.equal(full.is_package, true);
  assert.equal(full.package_items, "Lavagem descontaminante + Polimento técnico + Vitrificação 9H");
  assert.equal(full.price_hatch_cents, 165000);
  assert.equal(full.price_sedan_cents, 185000);
  assert.equal(full.price_suv_cents, 999999999);
  assert.equal(full.price_picape_cents, null);

  // Limite máximo exato de 400 caracteres em package_items
  assert.equal(
    studioServiceInput.safeParse({ ...baseService, package_items: "a".repeat(400) }).success,
    true,
  );
});

test("studioServiceInput rejeita floats, negativos, overflow, campos extras e package_items acima de 400 caracteres", () => {
  const invalidCentsCases = [
    ["float", 123.45],
    ["float pequeno", 0.5],
    ["negativo", -1],
    ["acima do teto", 1_000_000_000],
    ["string numérica", "150000"],
    ["NaN", Number.NaN],
    ["Infinity", Number.POSITIVE_INFINITY],
  ];

  for (const [label, invalidValue] of invalidCentsCases) {
    assert.equal(
      studioServiceInput.safeParse({ ...baseService, base_price_cents: invalidValue }).success,
      false,
      `base_price_cents (${label})`,
    );
    for (const field of sizePriceFields) {
      assert.equal(
        studioServiceInput.safeParse({ ...baseService, [field]: invalidValue }).success,
        false,
        `${field} (${label})`,
      );
    }
  }

  assert.equal(
    studioServiceInput.safeParse({ ...baseService, package_items: "a".repeat(401) }).success,
    false,
  );
  assert.equal(
    studioServiceInput.safeParse({ ...baseService, is_package: "true" }).success,
    false,
  );
  assert.equal(
    studioServiceInput.safeParse({ ...baseService, extra_field: 1 }).success,
    false,
  );
});

test("resolveServicePriceCents retorna o preço do porte configurado ou recorre ao preço base", () => {
  const catalogItem = {
    base_price_cents: 150000,
    price_hatch_cents: 0,
    price_sedan_cents: 175000,
    price_suv_cents: null,
    price_picape_cents: 230000,
  };

  assert.equal(resolveServicePriceCents(catalogItem), 150000);
  assert.equal(resolveServicePriceCents(catalogItem, null), 150000);
  assert.equal(resolveServicePriceCents(catalogItem, "hatch"), 0);
  assert.equal(resolveServicePriceCents(catalogItem, "sedan"), 175000);
  assert.equal(resolveServicePriceCents(catalogItem, "suv"), 150000);
  assert.equal(resolveServicePriceCents(catalogItem, "picape"), 230000);
});

test("publicStudioQuote e approvedQuoteReceipt validam recibo pós-aprovação e rejeitam chaves extras ou dados inválidos", () => {
  const baseQuote = {
    studio: "Estúdio Saints",
    vehicle: { brand: "Porsche", model: "911 Carrera", plate: "ABC1D23" },
    lines: [{ name: "Vitrificação 9H", description: "Proteção completa", quantity: 1, unit_cents: 320000 }],
    total_cents: 320000,
    expires_on: "2027-01-31",
  };
  const validReservation = {
    box_name: "Box 1",
    starts_at: "2027-01-10T09:00:00-03:00",
    ends_at: "2027-01-10T15:00:00-03:00",
    status: "confirmed",
    time_zone: "America/Sao_Paulo",
  };

  // Estados não aprovados sem campos de recibo
  for (const status of ["sent", "declined", "expired"]) {
    assert.equal(publicStudioQuote.safeParse({ ...baseQuote, status }).success, true, status);
  }

  // Aprovado com Pix e reserva vinculada
  const parsedQuote = publicStudioQuote.parse({
    ...baseQuote,
    status: "approved",
    pix_key: "pix@estudio.example",
    reservation: validReservation,
  });
  assert.equal(parsedQuote.pix_key, "pix@estudio.example");
  assert.equal(parsedQuote.reservation?.box_name, "Box 1");

  // Valores monetários inválidos no orçamento público
  assert.equal(
    publicStudioQuote.safeParse({ ...baseQuote, status: "sent", total_cents: 120.5 }).success,
    false,
  );
  assert.equal(
    publicStudioQuote.safeParse({
      ...baseQuote,
      status: "sent",
      lines: [{ ...baseQuote.lines[0], unit_cents: -10 }],
    }).success,
    false,
  );

  // Rejeição de chaves extras (strictObject) e status de reserva internos/inativos
  assert.equal(
    publicStudioQuote.safeParse({ ...baseQuote, status: "approved", extra: true }).success,
    false,
  );
  assert.equal(
    publicStudioQuote.safeParse({
      ...baseQuote,
      status: "approved",
      reservation: { ...validReservation, operational_notes: "segredo interno" },
    }).success,
    false,
  );
  for (const badStatus of ["cancelled", "rescheduled", "no_show", "blocked"]) {
    assert.equal(
      publicStudioQuote.safeParse({
        ...baseQuote,
        status: "approved",
        reservation: { ...validReservation, status: badStatus },
      }).success,
      false,
      badStatus,
    );
  }

  // approvedQuoteReceipt
  assert.deepEqual(approvedQuoteReceipt.parse({}), {});
  assert.equal(
    approvedQuoteReceipt.safeParse({ pix_key: "pix@estudio.example", reservation: validReservation }).success,
    true,
  );
  assert.equal(approvedQuoteReceipt.safeParse({ pix_key: "" }).success, false);
  assert.equal(approvedQuoteReceipt.safeParse({ pix_key: "x".repeat(78) }).success, false);
  assert.equal(approvedQuoteReceipt.safeParse({ unknown: 1 }).success, false);
});

test("pixKey normaliza formatos oficiais, aceita vazio para limpar e rejeita chaves inválidas", () => {
  for (const [input, expected] of [
    ["", ""],
    ["   ", ""],
    ["529.982.247-25", "52998224725"],
    ["12.345.678/0001-00", "12345678000100"],
    ["PIX@ESTUDIO.EXAMPLE", "pix@estudio.example"],
    ["+55 (27) 99999-0001", "+5527999990001"],
    ["550E8400-E29B-41D4-A716-446655440000", "550e8400-e29b-41d4-a716-446655440000"],
  ]) {
    assert.equal(pixKey.parse(input), expected, input);
  }

  for (const invalid of ["chave-invalida", "12345", "+0011999990000", "a".repeat(78)]) {
    assert.equal(pixKey.safeParse(invalid).success, false, invalid);
  }
});
