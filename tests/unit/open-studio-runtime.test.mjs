import assert from "node:assert/strict";
import { register } from "node:module";
import { test } from "node:test";

const srcRoot = new URL("../../src/", import.meta.url).href;
const tsUrl = import.meta.resolve("typescript");
const loaderSource = `
import { readFile } from "node:fs/promises";
import ts from ${JSON.stringify(tsUrl)};
const srcRoot = ${JSON.stringify(srcRoot)};
export async function resolve(specifier, context, nextResolve) {
  if (specifier === "server-only") {
    return { shortCircuit: true, url: "data:text/javascript,export {}" };
  }
  if (specifier === "next/headers") {
    return { shortCircuit: true, url: "data:text/javascript,export async function cookies() { return new Map(); }" };
  }
  if (specifier === "next/navigation") {
    return { shortCircuit: true, url: "data:text/javascript,export function redirect() { throw new Error('redirect'); }" };
  }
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
export async function load(url, context, nextLoad) {
  if (url.startsWith(srcRoot) && url.endsWith(".ts")) {
    const source = await readFile(new URL(url), "utf8");
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
      },
    });
    return { format: "module", shortCircuit: true, source: outputText };
  }
  return nextLoad(url, context);
}
`;

register(`data:text/javascript,${encodeURIComponent(loaderSource)}`);

const storeModule = await import("../../src/server/open-studio/store.ts");
let runtimePromise = null;
function loadRuntime() {
  runtimePromise ??= import("../../src/server/open-studio/runtime.ts");
  return runtimePromise;
}
let studioTodayPromise = null;
function loadStudioToday() {
  studioTodayPromise ??= import("../../src/server/modules/operations/studio-today.ts");
  return studioTodayPromise;
}

const BASE_URL = "http://open-studio.saints.local";

async function callFetch(path, init = {}) {
  const runtime = await loadRuntime();
  const response = await runtime.openStudioFetch(`${BASE_URL}${path}`, init);
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  return { response, data };
}

function postJson(path, body) {
  return callFetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function patchJson(path, body) {
  return callFetch(path, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

test("store falha explicitamente antes do registro de runtime.ts", async () => {
  const isolatedStore = await import("../../src/server/open-studio/store.ts?uninit=1");
  assert.throws(() => isolatedStore.getStore(), /initializer/i);
  assert.throws(() => isolatedStore.resetOpenStudioStore(), /initializer/i);
});

test("runtime expõe os 6 contratos públicos esperados", async () => {
  const runtime = await loadRuntime();
  assert.equal(runtime.OPEN_STUDIO_USER_ID, "00000000-0000-4000-8000-000000000101");
  assert.equal(runtime.OPEN_STUDIO_ORG_ID, "00000000-0000-4000-8000-000000000201");
  assert.equal(typeof runtime.resetOpenStudioStore, "function");
  assert.equal(typeof runtime.openStudioFetch, "function");
  assert.equal(typeof runtime.openStudioIdentity, "function");
  assert.equal(typeof runtime.openStudioPublicClient, "function");

  const identity = runtime.openStudioIdentity();
  assert.equal(identity.user.id, runtime.OPEN_STUDIO_USER_ID);
  assert.equal(typeof identity.client.from, "function");

  const publicClient = runtime.openStudioPublicClient();
  assert.equal(typeof publicClient.rpc, "function");

  const { response, data } = await callFetch("/auth/v1/user");
  assert.equal(response.status, 200);
  assert.equal(data.id, runtime.OPEN_STUDIO_USER_ID);
});

test("resetOpenStudioStore restaura o estado inicial determinístico", async () => {
  const runtime = await loadRuntime();
  runtime.resetOpenStudioStore();
  const before = await callFetch(`/rest/v1/commercial_contacts?organization_id=eq.${runtime.OPEN_STUDIO_ORG_ID}`);
  assert.equal(before.response.status, 200);
  const initialCount = before.data.length;
  assert.equal(initialCount, 4);

  const created = await postJson("/rest/v1/rpc/create_commercial_contact", {
    person_name: "Contato Temporário",
    address: "temp@saints.example",
    telephone: "27999990000",
    as_customer: true,
  });
  assert.equal(created.response.status, 200);
  assert.ok(typeof created.data === "string" && created.data.length > 0);

  const afterCreate = await callFetch(`/rest/v1/commercial_contacts?organization_id=eq.${runtime.OPEN_STUDIO_ORG_ID}`);
  assert.equal(afterCreate.data.length, initialCount + 1);

  runtime.resetOpenStudioStore();
  const afterReset = await callFetch(`/rest/v1/commercial_contacts?organization_id=eq.${runtime.OPEN_STUDIO_ORG_ID}`);
  assert.equal(afterReset.data.length, initialCount);
  assert.deepEqual(
    afterReset.data.map((row) => row.id),
    before.data.map((row) => row.id),
  );
});

test("rotas ou métodos não suportados retornam 404 open_studio_unsupported", async () => {
  const runtime = await loadRuntime();
  runtime.resetOpenStudioStore();

  const unknownPath = await callFetch("/rest/v1/non_existent_table");
  assert.equal(unknownPath.response.status, 404);
  assert.equal(unknownPath.data.code, "open_studio_unsupported");

  const unsupportedRestMethod = await callFetch("/rest/v1/studio_quote_listing", { method: "DELETE" });
  assert.equal(unsupportedRestMethod.response.status, 404);
  assert.equal(unsupportedRestMethod.data.code, "open_studio_unsupported");

  const unsupportedAgendaMethod = await callFetch("/rest/v1/organization_resource_reservations", { method: "PATCH" });
  assert.equal(unsupportedAgendaMethod.response.status, 404);
  assert.equal(unsupportedAgendaMethod.data.code, "open_studio_unsupported");

  const unsupportedRpcMethod = await callFetch("/rest/v1/rpc/create_commercial_contact", { method: "GET" });
  assert.equal(unsupportedRpcMethod.response.status, 404);
  assert.equal(unsupportedRpcMethod.data.code, "open_studio_unsupported");
});

test("create_resource_reservation rejeita conflito de horário no mesmo box com 23P01", async () => {
  const runtime = await loadRuntime();
  runtime.resetOpenStudioStore();
  const { boxes, services, contacts, vehicles } = storeModule.OPEN_STUDIO_IDS;

  const first = await postJson("/rest/v1/rpc/create_resource_reservation", {
    p_resource_id: boxes.box2,
    p_kind: "reservation",
    p_starts_at: "2032-05-10T10:00:00-03:00",
    p_ends_at: "2032-05-10T12:00:00-03:00",
    p_contact_id: contacts.rafael,
    p_asset_id: vehicles.bmw,
    p_service_id: services.lavagem,
    p_service_description: "Lavagem completa",
    p_initial_status: "confirmed",
  });
  assert.equal(first.response.status, 200);
  assert.ok(typeof first.data === "string");

  const overlap = await postJson("/rest/v1/rpc/create_resource_reservation", {
    p_resource_id: boxes.box2,
    p_kind: "reservation",
    p_starts_at: "2032-05-10T11:00:00-03:00",
    p_ends_at: "2032-05-10T13:00:00-03:00",
    p_contact_id: contacts.mariana,
    p_asset_id: vehicles.audi,
    p_service_id: services.lavagem,
    p_service_description: "Conflito no mesmo box",
    p_initial_status: "pending_confirmation",
  });
  assert.equal(overlap.response.status, 409);
  assert.equal(overlap.data.code, "23P01");
});

test("customer_assets normaliza placa e recusa duplicidade com 23505", async () => {
  const runtime = await loadRuntime();
  runtime.resetOpenStudioStore();
  const { contacts } = storeModule.OPEN_STUDIO_IDS;

  const created = await postJson("/rest/v1/customer_assets", {
    contact_id: contacts.rafael,
    identifier: "qwe-1r23",
    brand: "Porsche",
    model: "Macan",
    color: "Preto",
    year: 2024,
  });
  assert.equal(created.response.status, 201);
  assert.ok(created.data[0]?.id);

  const duplicate = await postJson("/rest/v1/customer_assets", {
    contact_id: contacts.camila,
    identifier: "QWE1R23",
    brand: "Audi",
    model: "A3",
  });
  assert.equal(duplicate.response.status, 409);
  assert.equal(duplicate.data.code, "23505");
});

test("ciclo de vida do orçamento: salvar, emitir link, ler e decidir", async () => {
  const runtime = await loadRuntime();
  runtime.resetOpenStudioStore();
  const { services, contacts, vehicles } = storeModule.OPEN_STUDIO_IDS;

  const noPhoneId = (
    await postJson("/rest/v1/rpc/create_commercial_contact", {
      person_name: "Cliente Sem Telefone",
      address: "sem-tel@saints.example",
      telephone: "",
      as_customer: true,
    })
  ).data;
  const noPhoneAssetId = (
    await postJson("/rest/v1/customer_assets", {
      contact_id: noPhoneId,
      identifier: "NOP1A23",
      brand: "Fiat",
      model: "Pulse",
    })
  ).data[0].id;

  const noPhoneQuoteId = (
    await postJson("/rest/v1/rpc/save_studio_quote", {
      request: "req-no-phone",
      contact: noPhoneId,
      asset: noPhoneAssetId,
      title: "Orçamento sem WhatsApp",
      expires_on: "2032-06-01",
      lines: [{ service: services.lavagem, description: "Lavagem", quantity: 1, unit_cents: 25000 }],
    })
  ).data;

  const blockedLink = await postJson("/rest/v1/rpc/issue_studio_quote_link", {
    document: noPhoneQuoteId,
    expected: 1,
    require_phone: true,
  });
  assert.equal(blockedLink.response.status, 422);
  assert.equal(blockedLink.data.code, "P0422");

  const savePayload = {
    request: "req-quote-lifecycle",
    contact: contacts.rafael,
    asset: vehicles.bmw,
    title: "Polimento Técnico Completo",
    expires_on: "2032-06-01",
    lines: [{ service: services.polimento, description: "Polimento", quantity: 1, unit_cents: 150000 }],
  };
  const saved = await postJson("/rest/v1/rpc/save_studio_quote", savePayload);
  assert.equal(saved.response.status, 200);
  const quoteId = saved.data;

  const idempotent = await postJson("/rest/v1/rpc/save_studio_quote", savePayload);
  assert.equal(idempotent.response.status, 200);
  assert.equal(idempotent.data, quoteId);

  const issued = await postJson("/rest/v1/rpc/issue_studio_quote_link", {
    document: quoteId,
    expected: 1,
    require_phone: true,
  });
  assert.equal(issued.response.status, 200);
  assert.ok(issued.data.token);
  assert.equal(issued.data.phone, "27997995181");

  const readPublic = await postJson("/rest/v1/rpc/read_studio_quote_link", {
    token: issued.data.token,
  });
  assert.equal(readPublic.response.status, 200);
  assert.equal(readPublic.data.status, "sent");
  assert.equal(readPublic.data.total_cents, 150000);

  const approved = await postJson("/rest/v1/rpc/decide_studio_quote_link", {
    token: issued.data.token,
    decision: "approved",
  });
  assert.equal(approved.response.status, 200);
  assert.equal(approved.data.status, "approved");

  const replay = await postJson("/rest/v1/rpc/decide_studio_quote_link", {
    token: issued.data.token,
    decision: "declined",
  });
  assert.equal(replay.response.status, 200);
  assert.equal(replay.data.error, "quote_decided");

  const editLocked = await postJson("/rest/v1/rpc/save_studio_quote", {
    ...savePayload,
    document: quoteId,
    expected: 1,
    request: "req-quote-edit-after-send",
  });
  assert.equal(editLocked.response.status, 409);
  assert.equal(editLocked.data.code, "40001");
});

test("entrega do atendimento exige próxima manutenção ou justificativa explícita (P0422)", async () => {
  const runtime = await loadRuntime();
  runtime.resetOpenStudioStore();
  const { boxes, services, contacts, vehicles } = storeModule.OPEN_STUDIO_IDS;

  const reservationId = (
    await postJson("/rest/v1/rpc/create_resource_reservation", {
      p_resource_id: boxes.box3,
      p_kind: "reservation",
      p_starts_at: "2032-05-12T09:00:00-03:00",
      p_ends_at: "2032-05-12T12:00:00-03:00",
      p_contact_id: contacts.mariana,
      p_asset_id: vehicles.audi,
      p_service_id: services.higienizacao,
      p_service_description: "Higienização interna",
      p_initial_status: "confirmed",
    })
  ).data;

  const attendanceId = (
    await postJson("/rest/v1/rpc/start_service_attendance", {
      reservation: reservationId,
    })
  ).data;
  assert.ok(typeof attendanceId === "string");

  const step1 = await postJson("/rest/v1/rpc/advance_service_attendance", {
    attendance: attendanceId,
    expected_revision: 1,
    next_stage: "in_progress",
  });
  assert.equal(step1.response.status, 200);
  assert.equal(step1.data.stage, "in_progress");

  const step2 = await postJson("/rest/v1/rpc/advance_service_attendance", {
    attendance: attendanceId,
    expected_revision: 2,
    next_stage: "ready",
  });
  assert.equal(step2.response.status, 200);
  assert.equal(step2.data.stage, "ready");

  const gated = await postJson("/rest/v1/rpc/advance_service_attendance", {
    attendance: attendanceId,
    expected_revision: 3,
    next_stage: "delivered",
    next_maintenance_on: null,
    skip_reason: "   ",
  });
  assert.equal(gated.response.status, 422);
  assert.equal(gated.data.code, "P0422");

  const delivered = await postJson("/rest/v1/rpc/advance_service_attendance", {
    attendance: attendanceId,
    expected_revision: 3,
    next_stage: "delivered",
    next_maintenance_on: "2032-08-12",
  });
  assert.equal(delivered.response.status, 200);
  assert.equal(delivered.data.stage, "delivered");
  assert.ok(typeof delivered.data.maintenance_return_id === "string");
});

test("workspace_search e search_vehicle_contacts exigem org válida e falham fechado para org alheia ou omitida", async () => {
  const runtime = await loadRuntime();
  runtime.resetOpenStudioStore();
  const foreignOrg = "00000000-0000-4000-8000-000000000999";

  for (const orgPayload of [{}, { org: undefined }, { org: foreignOrg }]) {
    const ws = await postJson("/rest/v1/rpc/workspace_search", {
      ...orgPayload,
      term: "ABC-4D21",
      search_kind: "all",
      page_offset: 0,
    });
    assert.equal(ws.response.status, 200);
    assert.deepEqual(ws.data, []);

    const svc = await postJson("/rest/v1/rpc/search_vehicle_contacts", {
      ...orgPayload,
      term: "ABC-4D21",
      include_archived: false,
      only_favorites: false,
      only_customers: false,
      page_offset: 0,
      row_limit: 25,
    });
    assert.equal(svc.response.status, 200);
    assert.deepEqual(svc.data, []);
  }

  const wsAllowed = await postJson("/rest/v1/rpc/workspace_search", {
    org: runtime.OPEN_STUDIO_ORG_ID,
    term: "ABC-4D21",
    search_kind: "all",
    page_offset: 0,
  });
  assert.equal(wsAllowed.response.status, 200);
  assert.ok(Array.isArray(wsAllowed.data) && wsAllowed.data.length >= 2);
  assert.ok(wsAllowed.data.some((item) => item.kind === "vehicle" && item.title.includes("ABC4D21")));
  assert.ok(wsAllowed.data.some((item) => item.kind === "quote"));

  const svcAllowed = await postJson("/rest/v1/rpc/search_vehicle_contacts", {
    org: runtime.OPEN_STUDIO_ORG_ID,
    term: "ABC-4D21",
    include_archived: false,
    only_favorites: false,
    only_customers: false,
    page_offset: 0,
    row_limit: 25,
  });
  assert.equal(svcAllowed.response.status, 200);
  assert.equal(svcAllowed.data.length, 1);
  assert.equal(svcAllowed.data[0].name, "Rafael Mendes");
});

test("catálogo no Open Studio valida centavos inteiros, preserva campos em PATCH parcial e persiste portes/pacotes", async () => {
  const runtime = await loadRuntime();
  runtime.resetOpenStudioStore();

  for (const invalidPayload of [
    { name: "Float Base", duration_value: 2, duration_unit: "hours", base_price_cents: 123.45 },
    { name: "Negativo Base", duration_value: 2, duration_unit: "hours", base_price_cents: -1 },
    { name: "Excesso Base", duration_value: 2, duration_unit: "hours", base_price_cents: 1_000_000_000 },
    { name: "Float Hatch", duration_value: 2, duration_unit: "hours", base_price_cents: 10000, price_hatch_cents: 99.9 },
    { name: "Negativo SUV", duration_value: 2, duration_unit: "hours", base_price_cents: 10000, price_suv_cents: -5 },
    { name: "Excesso Picape", duration_value: 2, duration_unit: "hours", base_price_cents: 10000, price_picape_cents: 1_000_000_000 },
    { name: "Pacote Longo", duration_value: 2, duration_unit: "hours", base_price_cents: 10000, is_package: true, package_items: "a".repeat(401) },
  ]) {
    const rejected = await postJson("/rest/v1/organization_service_catalog", {
      organization_id: runtime.OPEN_STUDIO_ORG_ID,
      ...invalidPayload,
    });
    assert.equal(rejected.response.status, 400, invalidPayload.name);
    assert.equal(rejected.data.code, "23514", invalidPayload.name);
  }

  const created = await postJson("/rest/v1/organization_service_catalog", {
    organization_id: runtime.OPEN_STUDIO_ORG_ID,
    name: "Combo Cristal",
    duration_value: 3,
    duration_unit: "hours",
    base_price_cents: 190000,
    is_package: true,
    package_items: "Lavagem + Polimento + Selante",
    price_hatch_cents: 170000,
    price_sedan_cents: 190000,
    price_suv_cents: 220000,
    price_picape_cents: 250000,
  });
  assert.equal(created.response.status, 201);
  const serviceId = created.data[0].id;

  const invalidPatch = await patchJson(
    `/rest/v1/organization_service_catalog?id=eq.${serviceId}&organization_id=eq.${runtime.OPEN_STUDIO_ORG_ID}&revision=eq.1`,
    { price_sedan_cents: 1900.5 },
  );
  assert.equal(invalidPatch.response.status, 400);
  assert.equal(invalidPatch.data.code, "23514");

  const partialPatch = await patchJson(
    `/rest/v1/organization_service_catalog?id=eq.${serviceId}&organization_id=eq.${runtime.OPEN_STUDIO_ORG_ID}&revision=eq.1`,
    { base_price_cents: 195000 },
  );
  assert.equal(partialPatch.response.status, 200);

  const fetched = await callFetch(
    `/rest/v1/organization_service_catalog?organization_id=eq.${runtime.OPEN_STUDIO_ORG_ID}&id=eq.${serviceId}`,
  );
  assert.equal(fetched.response.status, 200);
  assert.equal(fetched.data.length, 1);
  assert.equal(fetched.data[0].base_price_cents, 195000);
  assert.equal(fetched.data[0].is_package, true);
  assert.equal(fetched.data[0].package_items, "Lavagem + Polimento + Selante");
  assert.equal(fetched.data[0].price_hatch_cents, 170000);
  assert.equal(fetched.data[0].price_sedan_cents, 190000);
  assert.equal(fetched.data[0].price_suv_cents, 220000);
  assert.equal(fetched.data[0].price_picape_cents, 250000);
  assert.equal(fetched.data[0].revision, 2);
});

test("Open Studio persiste pix_key, filtra reservas por quote_document_id e expõe recibo apenas após aprovação", async () => {
  const runtime = await loadRuntime();
  runtime.resetOpenStudioStore();
  const { boxes, services, contacts, vehicles } = storeModule.OPEN_STUDIO_IDS;

  const invalidPix = await patchJson(
    `/rest/v1/organization_business_profiles?organization_id=eq.${runtime.OPEN_STUDIO_ORG_ID}`,
    { pix_key: "x".repeat(78) },
  );
  assert.equal(invalidPix.response.status, 400);
  assert.equal(invalidPix.data.code, "23514");

  const savedProfile = await patchJson(
    `/rest/v1/organization_business_profiles?organization_id=eq.${runtime.OPEN_STUDIO_ORG_ID}`,
    { pix_key: "pix-open-studio@saints.example" },
  );
  assert.equal(savedProfile.response.status, 200);
  assert.equal(savedProfile.data[0].pix_key, "pix-open-studio@saints.example");

  const quoteId = (
    await postJson("/rest/v1/rpc/save_studio_quote", {
      request: "req-receipt-open-studio",
      contact: contacts.rafael,
      asset: vehicles.bmw,
      title: "Orçamento com recibo e Pix",
      expires_on: "2032-08-01",
      lines: [{ service: services.polimento, description: "Combo completo", quantity: 1, unit_cents: 215000 }],
    })
  ).data;

  const issued = await postJson("/rest/v1/rpc/issue_studio_quote_link", {
    document: quoteId,
    expected: 1,
    require_phone: false,
  });
  assert.equal(issued.response.status, 200);
  const token = issued.data.token;

  const preRead = await postJson("/rest/v1/rpc/read_studio_quote_link", { token });
  assert.equal(preRead.response.status, 200);
  assert.deepEqual(Object.keys(preRead.data).sort(), ["expires_on", "lines", "status", "studio", "total_cents", "vehicle"]);
  assert.equal(preRead.data.status, "sent");

  const preReceipt = await postJson("/rest/v1/rpc/read_studio_quote_receipt", {
    p_org: runtime.OPEN_STUDIO_ORG_ID,
    p_document_id: quoteId,
  });
  assert.equal(preReceipt.response.status, 200);
  assert.equal(preReceipt.data, null);

  const decided = await postJson("/rest/v1/rpc/decide_studio_quote_link", {
    token,
    decision: "approved",
  });
  assert.equal(decided.response.status, 200);
  assert.deepEqual(decided.data, {
    status: "approved",
    pix_key: "pix-open-studio@saints.example",
  });

  const resId = (
    await postJson("/rest/v1/rpc/create_resource_reservation", {
      p_resource_id: boxes.box1,
      p_kind: "reservation",
      p_starts_at: "2032-08-02T09:00:00-03:00",
      p_ends_at: "2032-08-02T13:00:00-03:00",
      p_contact_id: contacts.rafael,
      p_asset_id: vehicles.bmw,
      p_service_id: services.polimento,
      p_quote_document_id: quoteId,
      p_service_description: "Polimento técnico vinculado",
      p_operational_notes: "Nota interna secreta",
      p_initial_status: "confirmed",
    })
  ).data;
  assert.ok(typeof resId === "string");

  // Cria também um bloqueio no mesmo período em outro box para confirmar o filtro por quote_document_id/kind/status
  await postJson("/rest/v1/rpc/create_resource_reservation", {
    p_resource_id: boxes.box2,
    p_kind: "block",
    p_starts_at: "2032-08-02T09:00:00-03:00",
    p_ends_at: "2032-08-02T11:00:00-03:00",
    p_block_reason: "Manutenção",
  });

  const filteredRes = await callFetch(
    `/rest/v1/organization_resource_reservations?organization_id=eq.${runtime.OPEN_STUDIO_ORG_ID}&quote_document_id=eq.${quoteId}&kind=eq.reservation&status=in.(pending_confirmation,confirmed,completed)`,
  );
  assert.equal(filteredRes.response.status, 200);
  assert.equal(filteredRes.data.length, 1);
  assert.equal(filteredRes.data[0].id, resId);

  const postRead = await postJson("/rest/v1/rpc/read_studio_quote_link", { token });
  assert.equal(postRead.response.status, 200);
  assert.equal(postRead.data.status, "approved");
  assert.equal(postRead.data.pix_key, "pix-open-studio@saints.example");
  assert.deepEqual(postRead.data.reservation, {
    box_name: "Box 1 · Polimento",
    starts_at: "2032-08-02T12:00:00.000Z",
    ends_at: "2032-08-02T16:00:00.000Z",
    status: "confirmed",
    time_zone: "America/Sao_Paulo",
  });
  assert.equal("operational_notes" in postRead.data.reservation, false);

  const postReceipt = await postJson("/rest/v1/rpc/read_studio_quote_receipt", {
    p_org: runtime.OPEN_STUDIO_ORG_ID,
    p_document_id: quoteId,
  });
  assert.equal(postReceipt.response.status, 200);
  assert.deepEqual(postReceipt.data, {
    pix_key: "pix-open-studio@saints.example",
    reservation: postRead.data.reservation,
  });

  const foreignReceipt = await postJson("/rest/v1/rpc/read_studio_quote_receipt", {
    p_org: "00000000-0000-4000-8000-000000000999",
    p_document_id: quoteId,
  });
  assert.equal(foreignReceipt.response.status, 403);
  assert.equal(foreignReceipt.data.code, "42501");
});

async function withDemoEnv(fn) {
  const keys = [
    "SAINTS_DEMO_MODE",
    "SAINTS_AUTH_TEST",
    "SAINTS_REQUIRE_AUTH",
    "SITE_ENVIRONMENT",
    "SITE_URL",
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  ];
  const prev = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  process.env.SAINTS_DEMO_MODE = "1";
  delete process.env.SAINTS_AUTH_TEST;
  delete process.env.SAINTS_REQUIRE_AUTH;
  delete process.env.SITE_ENVIRONMENT;
  delete process.env.SITE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  try {
    return await fn();
  } finally {
    for (const key of keys) {
      if (prev[key] === undefined) delete process.env[key];
      else process.env[key] = prev[key];
    }
  }
}

test("Open Studio checklist, limite de 6 fotos por etapa, wire-format storage-js e assinatura", async () => {
  const runtime = await loadRuntime();
  runtime.resetOpenStudioStore();
  const orgId = runtime.OPEN_STUDIO_ORG_ID;
  const attId = storeModule.OPEN_STUDIO_IDS.attendances.bmw;
  const { client } = runtime.openStudioIdentity();

  // 1. update_attendance_checklist persiste avarias, consentimento e revisão otimista
  const updated1 = await postJson("/rest/v1/rpc/update_attendance_checklist", {
    org: orgId,
    attendance: attId,
    expected_revision: 2,
    damage_notes: "  Arranhão leve na porta traseira direita  ",
    consent: true,
  });
  assert.equal(updated1.response.status, 200);
  assert.equal(updated1.data.revision, 3);
  assert.equal(updated1.data.pre_existing_damage_notes, "Arranhão leve na porta traseira direita");
  assert.equal(updated1.data.promo_consent, true);
  assert.ok(updated1.data.promo_consent_at);
  const firstConsentAt = updated1.data.promo_consent_at;

  // Revisão obsoleta retorna 409 (40001)
  const staleChecklist = await postJson("/rest/v1/rpc/update_attendance_checklist", {
    org: orgId,
    attendance: attId,
    expected_revision: 2,
    damage_notes: "Tentativa obsoleta",
  });
  assert.equal(staleChecklist.response.status, 409);
  assert.equal(staleChecklist.data.code, "40001");

  // Manter consent=true preserva promo_consent_at; consent=false limpa promo_consent_at
  const keepConsent = await postJson("/rest/v1/rpc/update_attendance_checklist", {
    org: orgId,
    attendance: attId,
    expected_revision: 3,
    consent: true,
  });
  assert.equal(keepConsent.response.status, 200);
  assert.equal(keepConsent.data.revision, 4);
  assert.equal(keepConsent.data.promo_consent_at, firstConsentAt);

  const revokeConsent = await postJson("/rest/v1/rpc/update_attendance_checklist", {
    org: orgId,
    attendance: attId,
    expected_revision: 4,
    consent: false,
  });
  assert.equal(revokeConsent.response.status, 200);
  assert.equal(revokeConsent.data.revision, 5);
  assert.equal(revokeConsent.data.promo_consent, false);
  assert.equal(revokeConsent.data.promo_consent_at, null);

  // 2. Wire format storage-js: upload raw Uint8Array, duplicate 409, invalid MIME 415, createSignedUrls, GET signed, remove({ prefixes })
  const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
  const badMimeRes = await runtime.openStudioFetch(
    `${BASE_URL}/storage/v1/object/studio-attendance-photos/${orgId}/${attId}/entrada/11111111-1111-4111-8111-111111111111.jpg`,
    {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: jpegBytes,
    },
  );
  assert.equal(badMimeRes.status, 415);

  const uploadedPaths = [];
  const photoIds = [];
  for (let i = 1; i <= 6; i++) {
    const fileUuid = `00000000-0000-4000-8000-00000000090${i}`;
    const storagePath = `${orgId}/${attId}/entrada/${fileUuid}.jpg`;
    const up = await client.storage.from("studio-attendance-photos").upload(storagePath, jpegBytes, {
      contentType: "image/jpeg",
      upsert: false,
    });
    assert.equal(up.error, null);
    assert.equal(up.data?.path, storagePath);

    // Duplicata sem upsert falha com erro
    if (i === 1) {
      const dup = await client.storage.from("studio-attendance-photos").upload(storagePath, jpegBytes, {
        contentType: "image/jpeg",
        upsert: false,
      });
      assert.ok(dup.error);
    }

    const added = await postJson("/rest/v1/rpc/add_service_attendance_photo", {
      org: orgId,
      attendance: attId,
      phase: "entrada",
      storage_path: storagePath,
      file_name: `entrada-${i}.jpg`,
      mime_type: "image/jpeg",
      size_bytes: jpegBytes.byteLength,
    });
    assert.equal(added.response.status, 200);
    assert.ok(typeof added.data === "string");
    uploadedPaths.push(storagePath);
    photoIds.push(added.data);
  }

  // 7ª foto na mesma etapa ("entrada") é bloqueada com 422 P0422
  const seventhPath = `${orgId}/${attId}/entrada/00000000-0000-4000-8000-000000000907.jpg`;
  const seventhRpc = await postJson("/rest/v1/rpc/add_service_attendance_photo", {
    org: orgId,
    attendance: attId,
    phase: "entrada",
    storage_path: seventhPath,
    file_name: "entrada-7.jpg",
    mime_type: "image/jpeg",
    size_bytes: jpegBytes.byteLength,
  });
  assert.equal(seventhRpc.response.status, 422);
  assert.equal(seventhRpc.data.code, "P0422");

  // Etapa "entrega" continua aceitando normalmente
  const deliveryPath = `${orgId}/${attId}/entrega/00000000-0000-4000-8000-000000000908.png`;
  const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const deliveryUp = await client.storage.from("studio-attendance-photos").upload(deliveryPath, pngBytes, {
    contentType: "image/png",
    upsert: false,
  });
  assert.equal(deliveryUp.error, null);
  const deliveryRpc = await postJson("/rest/v1/rpc/add_service_attendance_photo", {
    org: orgId,
    attendance: attId,
    phase: "entrega",
    storage_path: deliveryPath,
    file_name: "entrega-1.png",
    mime_type: "image/png",
    size_bytes: pngBytes.byteLength,
  });
  assert.equal(deliveryRpc.response.status, 200);

  // createSignedUrls devolve signedUrl funcional no wire format do storage-js
  const signedRes = await client.storage
    .from("studio-attendance-photos")
    .createSignedUrls([uploadedPaths[0], deliveryPath], 300);
  assert.equal(signedRes.error, null);
  assert.equal(signedRes.data?.length, 2);
  assert.ok(signedRes.data[0].signedUrl.includes("/storage/v1/object/sign/studio-attendance-photos/"));

  const fetchedBlobRes = await runtime.openStudioFetch(signedRes.data[0].signedUrl);
  assert.equal(fetchedBlobRes.status, 200);
  assert.equal(fetchedBlobRes.headers.get("content-type"), "image/jpeg");
  assert.equal(fetchedBlobRes.headers.get("cache-control"), "private, no-store");
  assert.equal(fetchedBlobRes.headers.get("x-content-type-options"), "nosniff");
  assert.deepEqual(new Uint8Array(await fetchedBlobRes.arrayBuffer()), jpegBytes);

  // Token adulterado é rejeitado no storage signed endpoint
  const tamperedUrl = new URL(signedRes.data[0].signedUrl);
  tamperedUrl.searchParams.set("token", "tampered-token");
  const tamperedBlobRes = await runtime.openStudioFetch(tamperedUrl.toString());
  assert.equal(tamperedBlobRes.status, 403);

  // delete_service_attendance_photo + storage.remove([path])
  const deletedRpc = await postJson("/rest/v1/rpc/delete_service_attendance_photo", {
    org: orgId,
    attendance: attId,
    photo_id: photoIds[0],
  });
  assert.equal(deletedRpc.response.status, 200);
  assert.equal(deletedRpc.data, uploadedPaths[0]);

  const removedStorage = await client.storage.from("studio-attendance-photos").remove([uploadedPaths[0]]);
  assert.equal(removedStorage.error, null);
  assert.equal(removedStorage.data?.length, 1);

  // Token anteriormente emitido para a foto removida não funciona mais
  const deletedBlobRes = await runtime.openStudioFetch(signedRes.data[0].signedUrl);
  assert.equal(deletedBlobRes.status, 403);
});

test("GET .../photos/[photoId] falha fechado sem sig/exp, com expiração/adulteração ou org alheia mesmo em SAINTS_DEMO_MODE=1", async () => {
  await withDemoEnv(async () => {
    const runtime = await loadRuntime();
    runtime.resetOpenStudioStore();
    const studioToday = await loadStudioToday();
    const orgId = runtime.OPEN_STUDIO_ORG_ID;
    const foreignOrgId = "00000000-0000-4000-8000-000000000999";
    const attId = storeModule.OPEN_STUDIO_IDS.attendances.bmw;
    const foreignAttId = storeModule.OPEN_STUDIO_IDS.attendances.jeep;
    const { client } = runtime.openStudioIdentity();

    const webpBytes = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]);
    const storagePath = `${orgId}/${attId}/entrada/00000000-0000-4000-8000-000000000911.webp`;
    await client.storage.from("studio-attendance-photos").upload(storagePath, webpBytes, {
      contentType: "image/webp",
      upsert: false,
    });
    const added = await postJson("/rest/v1/rpc/add_service_attendance_photo", {
      org: orgId,
      attendance: attId,
      phase: "entrada",
      storage_path: storagePath,
      file_name: "frente.webp",
      mime_type: "image/webp",
      size_bytes: webpBytes.byteLength,
    });
    const photoId = added.data;

    // Hidrata board para emitir URL assinada mesma origem com sig & exp
    const board = await studioToday.readStudioTodayBoard(orgId);
    const entry = board.boxes.flatMap((box) => box.entries).find((item) => item.attendance?.id === attId);
    assert.ok(entry?.attendance);
    assert.equal(entry.attendance.photos.length, 1);
    const signedPhotoUrl = new URL(entry.attendance.photos[0].url, "http://localhost");
    const validSig = signedPhotoUrl.searchParams.get("sig");
    const validExp = signedPhotoUrl.searchParams.get("exp");
    assert.ok(validSig && validExp);

    // 1. Token válido devolve bytes + headers privados seguros
    const okRes = await studioToday.readAttendancePhoto(
      orgId,
      attId,
      photoId,
      new URLSearchParams({ sig: validSig, exp: validExp }),
    );
    assert.equal(okRes.status, 200);
    assert.equal(okRes.headers.get("content-type"), "image/webp");
    assert.equal(okRes.headers.get("cache-control"), "private, no-store");
    assert.equal(okRes.headers.get("x-content-type-options"), "nosniff");
    assert.deepEqual(new Uint8Array(await okRes.arrayBuffer()), webpBytes);

    // 2. Sem sig / exp -> forbidden
    await assert.rejects(
      studioToday.readAttendancePhoto(orgId, attId, photoId, new URLSearchParams()),
      (err) => err?.code === "forbidden",
    );
    await assert.rejects(
      studioToday.readAttendancePhoto(orgId, attId, photoId, new URLSearchParams({ sig: validSig })),
      (err) => err?.code === "forbidden",
    );

    // 3. sig adulterado ou exp adulterado -> forbidden
    await assert.rejects(
      studioToday.readAttendancePhoto(
        orgId,
        attId,
        photoId,
        new URLSearchParams({ sig: `${validSig}x`, exp: validExp }),
      ),
      (err) => err?.code === "forbidden",
    );
    await assert.rejects(
      studioToday.readAttendancePhoto(
        orgId,
        attId,
        photoId,
        new URLSearchParams({ sig: validSig, exp: String(Number(validExp) + 1000) }),
      ),
      (err) => err?.code === "forbidden",
    );

    // 4. Token expirado -> forbidden
    const store = storeModule.getStore();
    const tokenEntry = store.signedPhotoTokens.get(validSig);
    assert.ok(tokenEntry);
    tokenEntry.expiresAt = Date.now() - 1000;
    await assert.rejects(
      studioToday.readAttendancePhoto(
        orgId,
        attId,
        photoId,
        new URLSearchParams({ sig: validSig, exp: String(tokenEntry.expiresAt) }),
      ),
      (err) => err?.code === "forbidden",
    );

    // 5. Cross-org ou attendanceId divergente -> not_found / forbidden
    tokenEntry.expiresAt = Date.now() + 60_000;
    await assert.rejects(
      studioToday.readAttendancePhoto(
        foreignOrgId,
        attId,
        photoId,
        new URLSearchParams({ sig: validSig, exp: validExp }),
      ),
      (err) => err?.code === "not_found",
    );
    await assert.rejects(
      studioToday.readAttendancePhoto(
        orgId,
        foreignAttId,
        photoId,
        new URLSearchParams({ sig: validSig, exp: validExp }),
      ),
      (err) => err?.code === "forbidden",
    );
  });
});

test("readStudioMaintenanceReturns hidrata last_service_at a partir do atendimento entregue e do ativo", async () => {
  await withDemoEnv(async () => {
    const runtime = await loadRuntime();
    runtime.resetOpenStudioStore();
    const studioToday = await loadStudioToday();
    const orgId = runtime.OPEN_STUDIO_ORG_ID;

    // Seed inicial de retornos aponta para prev (ou asset): last_service_at pode vir do ativo
    const initialReturns = await studioToday.readStudioMaintenanceReturns(orgId);
    assert.ok(initialReturns.returns.length >= 2);
    const rafaelInitial = initialReturns.returns.find(
      (item) => item.id === storeModule.OPEN_STUDIO_IDS.returns.rafael,
    );
    assert.ok(rafaelInitial);
    assert.equal("last_service_at" in rafaelInitial, true);
    assert.ok(typeof rafaelInitial.last_service_at === "string" && rafaelInitial.last_service_at.length > 0);

    // Entregar atendimento pronto (jeep) com data de manutenção gera retorno com last_service_at = delivered_at
    const delivered = await postJson("/rest/v1/rpc/advance_service_attendance", {
      attendance: storeModule.OPEN_STUDIO_IDS.attendances.jeep,
      expected_revision: 3,
      next_stage: "delivered",
      next_maintenance_on: "2032-09-15",
    });
    assert.equal(delivered.response.status, 200);
    const createdReturnId = delivered.data.maintenance_return_id;
    assert.ok(createdReturnId);

    const store = storeModule.getStore();
    const jeepAttendance = store.attendances.get(storeModule.OPEN_STUDIO_IDS.attendances.jeep);
    assert.ok(jeepAttendance?.delivered_at);

    const afterDelivery = await studioToday.readStudioMaintenanceReturns(orgId);
    const createdReturn = afterDelivery.returns.find((item) => item.id === createdReturnId);
    assert.ok(createdReturn);
    assert.equal(createdReturn.last_service_at, jeepAttendance.delivered_at);
  });
});
