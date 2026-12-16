import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import {
  createSimulatedEmail,
  createSimulatedWhatsApp,
  monitorConnection,
} from "../../src/server/modules/connection-monitor/worker.ts";

const organizationId = randomUUID();
const incidentId = randomUUID();
const checkedAt = "2026-12-12T18:10:00.000Z";
const now = () => new Date(checkedAt);

test("a sondagem usa um marcador aleatório sem números na mensagem à IA", async ({ mock }) => {
  mock.method(globalThis.crypto, "randomUUID", () => "12345678-abcd-4def-8abc-abcdefabcdef");
  const whatsApp = createSimulatedWhatsApp({
    check: () => "connected",
    reply({ message, expectedReply }) {
      assert.match(expectedReply, /^SAINTS-OK-[a-p-]{36}$/u);
      assert.equal(message, "Responda somente com " + expectedReply);
      return expectedReply;
    },
  });
  assert.equal(await whatsApp.probe(organizationId, incidentId, new AbortController().signal), true);
});

test("uma falha do provedor registra estado desconhecido e não dispara ações", async () => {
  const expected = { status: "unknown", checkedAt, simulated: true };
  const store = {
    async recordCheck(org, check) {
      assert.equal(org, organizationId);
      assert.deepEqual(check, expected);
      return { incidentId, alertClaimed: false, probeRequired: false };
    },
    async recordAlertResult() { assert.fail("Gravou um alerta em estado desconhecido."); },
    async recordRecovery() { assert.fail("Gravou retomada em estado desconhecido."); },
  };
  const whatsApp = createSimulatedWhatsApp({
    check() { throw new Error("Provedor indisponível"); },
  });
  const email = createSimulatedEmail(() => assert.fail("Enviou um alerta em estado desconhecido."));
  assert.deepEqual(await monitorConnection({ organizationId, store, whatsApp, email, now }), expected);
});

test("o worker envia somente após reserva e registra resultado incerto sem reenviar", async () => {
  let alertClaimed = true;
  const results = [];
  const attempts = [];
  const store = {
    async recordCheck() {
      const claim = alertClaimed;
      alertClaimed = false;
      return { incidentId, alertClaimed: claim, probeRequired: false };
    },
    async recordAlertResult(...args) { results.push(args); },
    async recordRecovery() { assert.fail("Gravou retomada durante uma queda."); },
  };
  const whatsApp = createSimulatedWhatsApp({ check: () => "disconnected" });
  const email = createSimulatedEmail(alert => {
    attempts.push(alert);
    throw new Error("Resultado do e-mail indeterminado");
  });
  const options = { organizationId, store, whatsApp, email, now };
  await monitorConnection(options);
  await monitorConnection(options);
  assert.deepEqual(attempts, [{ organizationId, incidentId, checkedAt, recipient: `responsavel+${organizationId}@saints.example` }]);
  assert.deepEqual(results, [[organizationId, incidentId, "unknown"]]);
});
