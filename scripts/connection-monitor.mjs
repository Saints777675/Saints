import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  createSimulatedEmail,
  createSimulatedWhatsApp,
  monitorConnection,
} from "../src/server/modules/connection-monitor/worker.ts";

const observation = z.object({
  incident_id: z.uuid().nullable(),
  alert_claimed: z.boolean(),
  probe_required: z.boolean(),
});

function localDatabaseUrl(value) {
  const url = URL.parse(value ?? "");
  if (!url || url.protocol !== "http:" || !["127.0.0.1", "[::1]"].includes(url.hostname)
    || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("Configure a URL HTTP do Supabase local em SAINTS_CONNECTION_LOCAL_URL.");
  }
  return url.origin;
}

function monitorStore(client) {
  async function rpc(name, parameters) {
    const { data, error } = await client.rpc(name, parameters);
    if (error) throw new Error("Supabase local indisponível ou migration do monitor ausente.");
    return data;
  }

  return {
    async recordCheck(organizationId, check) {
      const result = observation.parse(await rpc("record_whatsapp_check", {
        p_organization_id: organizationId,
        p_status: check.status,
        p_checked_at: check.checkedAt,
        p_simulated: check.simulated,
      }));
      return {
        incidentId: result.incident_id,
        alertClaimed: result.alert_claimed,
        probeRequired: result.probe_required,
      };
    },
    async recordAlertResult(organizationId, incidentId, result) {
      await rpc("record_whatsapp_alert_result", {
        p_organization_id: organizationId,
        p_incident_id: incidentId,
        p_result: result,
      });
    },
    async recordRecovery(organizationId, incidentId, checkedAt) {
      await rpc("record_whatsapp_recovery", {
        p_organization_id: organizationId,
        p_incident_id: incidentId,
        p_checked_at: checkedAt,
      });
    },
  };
}

async function main() {
  const { values } = parseArgs({ options: {
    simulate: { type: "boolean" },
    organization: { type: "string" },
    status: { type: "string" },
    once: { type: "boolean" },
  } });
  const organization = z.uuid().safeParse(values.organization);
  const status = z.enum(["connected", "disconnected", "unknown"]).safeParse(values.status);
  if (!values.simulate || !organization.success || !status.success) {
    throw new Error("Use --simulate --organization <UUID> --status <connected|disconnected|unknown> [--once].");
  }
  const url = localDatabaseUrl(process.env.SAINTS_CONNECTION_LOCAL_URL);
  const key = process.env.SAINTS_CONNECTION_LOCAL_SERVICE_KEY;
  if (!key) throw new Error("Configure SAINTS_CONNECTION_LOCAL_SERVICE_KEY apenas no processo local.");

  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: (input, init) => fetch(input, {
        ...init,
        redirect: "error",
        signal: init?.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(5_000)]) : AbortSignal.timeout(5_000),
      }),
    },
  });
  const store = monitorStore(client);
  const whatsApp = createSimulatedWhatsApp({
    check: () => status.data,
    reply: ({ message }) => message.match(/SAINTS-OK-[\da-f-]+$/)?.[0] ?? "",
  });
  const email = createSimulatedEmail(() => {
    console.log("Alerta simulado para o responsável fictício.");
  });
  do {
    try {
      const check = await monitorConnection({ organizationId: organization.data, store, whatsApp, email });
      console.log(`[simulação] WhatsApp ${check.status} · ${check.checkedAt}`);
    } catch {
      console.error("Falha ao registrar a verificação no Supabase local.");
      if (values.once) process.exitCode = 1;
    }
    if (!values.once) await sleep(60_000);
  } while (!values.once);
}

main().catch(() => {
  console.error("Monitor local não iniciado. Confira a URL de loopback, a chave local e os argumentos --simulate --organization <UUID> --status <connected|disconnected|unknown> [--once].");
  process.exitCode = 1;
});
