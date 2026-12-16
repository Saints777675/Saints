import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { expect, test } from "@playwright/test";
import {
  createSimulatedEmail,
  createSimulatedWhatsApp,
  monitorConnection,
  type ChannelStatus,
  type MonitorStore,
} from "../../src/server/modules/connection-monitor/worker";

test("o alerta único e a retomada do WhatsApp simulado passam pela migration e pela Saints IA", async ({ page, request, baseURL }) => {
  const provider = "http://127.0.0.1:3182";
  const email = `monitor-ai-${randomUUID()}@saints.example`;
  const signup = await request.post(provider + "/auth/v1/signup", {
    data: { email, password: randomUUID() + "-Aa1!", data: { full_name: "Pessoa de teste" } },
  });
  expect(signup.ok()).toBeTruthy();
  const confirmation = await request.get(provider + "/test/latest-email", { params: { address: email } });
  const { hash, type } = await confirmation.json();
  await page.goto("/auth/confirm?" + new URLSearchParams({ token_hash: hash, type }));
  await page.getByLabel("Nome do seu espaço").fill("Empresa de teste");
  await page.getByRole("button", { name: "Criar meu espaço" }).click();
  await expect(page).toHaveURL(/\/app(?:#primeiro-orcamento)?$/);
  const organizations = await page.request.get("/api/v1/organizations");
  expect(organizations.ok()).toBeTruthy();
  const { data: [{ id: organizationId }] } = await organizations.json();
  const db = new PGlite();
  try {
    await db.exec(`
      create role authenticated;
      create role anon;
      create role service_role;
      create schema auth;
      create schema saints_private;
      create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
      create table public.organizations (id uuid primary key);
      create table public.organization_members (organization_id uuid, user_id uuid);
    `);
    await db.exec(await readFile("supabase/migrations/20261212210000_connection_monitor.sql", "utf8"));
    await db.query("insert into public.organizations values ($1)", [organizationId]);
    await db.exec("set role service_role");

    const store: MonitorStore = {
      async recordCheck(org, check) {
        const { rows: [{ result }] } = await db.query<{ result: { incident_id: string | null; alert_claimed: boolean; probe_required: boolean } }>(
          "select public.record_whatsapp_check($1, $2, $3, $4) as result",
          [org, check.status, check.checkedAt, check.simulated],
        );
        return { incidentId: result.incident_id, alertClaimed: result.alert_claimed, probeRequired: result.probe_required };
      },
      async recordAlertResult(org, incident, result) {
        await db.query("select public.record_whatsapp_alert_result($1, $2, $3)", [org, incident, result]);
      },
      async recordRecovery(org, incident, checkedAt) {
        await db.query("select public.record_whatsapp_recovery($1, $2, $3)", [org, incident, checkedAt]);
      },
    };
    const startedAt = Date.now() - 12 * 60_000;
    let status: ChannelStatus = "disconnected";
    let validReply = false;
    let probeOrganization: string | undefined;
    let responseCode: number | undefined;
    const whatsApp = createSimulatedWhatsApp({
      check: () => status,
      async reply({ organizationId: org, message }) {
        probeOrganization = org;
        if (!validReply) return "Resposta sem o identificador do teste.";
        const response = await page.request.post("/api/v1/assistant/gemini/ai/chat", {
          headers: { Origin: baseURL! },
          data: { message, request_id: randomUUID(), temporary: true, acknowledge_privacy: true },
        });
        responseCode = response.status();
        if (!response.ok()) return "";
        const { data } = await response.json();
        return data.answer;
      },
    });
    const alerts: string[] = [];
    const mail = createSimulatedEmail(({ incidentId }) => { alerts.push(incidentId); });
    const observe = (elapsed: number) => monitorConnection({
      organizationId, store, whatsApp, email: mail, now: () => new Date(startedAt + elapsed),
    });
    for (let minute = 0; minute < 10; minute++) await observe(minute * 60_000);
    await observe(599_999);
    expect(alerts).toHaveLength(0);
    await observe(600_000);
    await observe(601_000);
    expect(alerts).toHaveLength(1);

    status = "connected";
    await observe(602_000);
    await db.exec("reset role");
    const before = await db.query("select recovered_at from saints_private.connection_incidents");
    expect(before.rows).toEqual([{ recovered_at: null }]);

    validReply = true;
    await db.exec("set role service_role");
    await observe(603_000);
    expect(responseCode).toBe(200);
    expect(probeOrganization).toBe(organizationId);
    await db.exec("reset role");
    const after = await db.query<{ id: string; alert_result: string; recovery_seconds: string }>(`
      select id, alert_result, recovery_duration_seconds::text as recovery_seconds
      from saints_private.connection_incidents where organization_id = $1
    `, [organizationId]);
    expect(after.rows).toHaveLength(1);
    expect(after.rows[0]).toMatchObject({ id: alerts[0], alert_result: "sent" });
    expect(Number(after.rows[0].recovery_seconds)).toBeGreaterThanOrEqual(603);
  } finally {
    await db.close();
  }
});
