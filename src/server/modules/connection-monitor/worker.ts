import type { ConnectionStatus } from "../../../features/workspace/connection-status";

export type ChannelStatus = ConnectionStatus["status"];

export interface ConnectionCheck {
  status: ChannelStatus;
  checkedAt: string;
  simulated: boolean;
}

export interface CheckResult {
  incidentId: string | null;
  alertClaimed: boolean;
  probeRequired: boolean;
}

export type AlertResult = "sent" | "unknown";

export interface MonitorStore {
  recordCheck(organizationId: string, check: ConnectionCheck): Promise<CheckResult>;
  recordAlertResult(organizationId: string, incidentId: string, result: AlertResult): Promise<void>;
  recordRecovery(organizationId: string, incidentId: string, checkedAt: string): Promise<void>;
}

export interface WhatsAppAdapter {
  readonly simulated: boolean;
  check(organizationId: string, signal: AbortSignal): Promise<ChannelStatus>;
  probe(organizationId: string, incidentId: string, signal: AbortSignal): Promise<boolean>;
}

export interface ConnectionAlert {
  organizationId: string;
  incidentId: string;
  checkedAt: string;
}

export interface EmailAdapter {
  sendAlert(alert: ConnectionAlert, signal: AbortSignal): Promise<void>;
}

interface MonitorOptions {
  organizationId: string;
  store: MonitorStore;
  whatsApp: WhatsAppAdapter;
  email: EmailAdapter;
  now?: () => Date;
}

async function withDeadline<T>(operation: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const abort = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation(abort.signal),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          abort.abort();
          reject(new Error("Tempo de espera do transporte expirado."));
        }, 5000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export async function monitorConnection({
  organizationId, store, whatsApp, email, now = () => new Date(),
}: MonitorOptions): Promise<ConnectionCheck> {
  const checkedAt = now().toISOString();
  const status = await withDeadline(signal => whatsApp.check(organizationId, signal)).catch(() => "unknown" as const);
  const check = {status, checkedAt, simulated: whatsApp.simulated};
  const {incidentId, alertClaimed, probeRequired} = await store.recordCheck(organizationId, check);

  if (incidentId && alertClaimed && status === "disconnected") {
    const result = await withDeadline(signal => email.sendAlert({organizationId, incidentId, checkedAt}, signal))
      .then(() => "sent" as const, () => "unknown" as const);
    await store.recordAlertResult(organizationId, incidentId, result);
  }

  if (incidentId && probeRequired && status === "connected") {
    const resumed = await withDeadline(signal => whatsApp.probe(organizationId, incidentId, signal)).catch(() => false);
    if (resumed) await store.recordRecovery(organizationId, incidentId, checkedAt);
  }

  return check;
}

interface SimulatedMessage {
  organizationId: string;
  incidentId: string;
  message: string;
  expectedReply: string;
}

export function createSimulatedWhatsApp({check, reply}: {
  check: (organizationId: string) => ChannelStatus | Promise<ChannelStatus>;
  reply?: (message: SimulatedMessage) => string | Promise<string>;
}): WhatsAppAdapter {
  return {
    simulated: true,
    async check(organizationId) {
      return check(organizationId);
    },
    async probe(organizationId, incidentId) {
      if (!reply) return false;
      // Keep the simulated marker alphabetic so it cannot look like a phone number.
      const marker = crypto.randomUUID().replace(/[0-9]/g, digit => "ghijklmnop"[Number(digit)]);
      const expectedReply = `SAINTS-OK-${marker}`;
      const message = `Responda somente com ${expectedReply}`;
      const answer = await reply({organizationId, incidentId, message, expectedReply});
      return answer.trim() === expectedReply;
    },
  };
}

export function createSimulatedEmail(
  deliver?: (alert: ConnectionAlert & { recipient: string }) => void | Promise<void>,
): EmailAdapter {
  return {
    async sendAlert(alert) {
      await deliver?.({ ...alert, recipient: `responsavel+${alert.organizationId}@saints.example` });
    },
  };
}
