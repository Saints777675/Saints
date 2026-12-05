import "server-only";
import { parseSiteOrigin } from "@/config/environment";
import { siteOrigin } from "@/config/site";

export type ReviewDeliveryChannel = "manual" | "simulated";

export type ReviewDeliveryResult = {
  delivered: boolean;
  channel: ReviewDeliveryChannel;
  status: "pending" | "sent" | "failed";
  failureReason: string;
};

export interface ReviewDeliveryTransport {
  readonly channel: ReviewDeliveryChannel;
  send(input: { inviteText: string; simulateFailure?: boolean }): Promise<ReviewDeliveryResult>;
}

export const externalReviewChannelHomologated = false;

export function reviewSimulationAllowed(): boolean {
  const origin = parseSiteOrigin(siteOrigin());
  const localOrigin = Boolean(origin && ["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname));
  return process.env.SITE_ENVIRONMENT === "local" && (localOrigin || process.env.SAINTS_AUTH_TEST === "1");
}

export const manualReviewTransport: ReviewDeliveryTransport = {
  channel: "manual",
  async send() {
    return {
      delivered: true,
      channel: "manual",
      status: "sent",
      failureReason: "",
    };
  },
};

export const simulatedReviewTransport: ReviewDeliveryTransport = {
  channel: "simulated",
  async send({ simulateFailure }) {
    if (simulateFailure) {
      return {
        delivered: false,
        channel: "simulated",
        status: "failed",
        failureReason: "Falha simulada no canal de envio.",
      };
    }
    return {
      delivered: true,
      channel: "simulated",
      status: "sent",
      failureReason: "",
    };
  },
};

export function selectReviewTransport(channel: ReviewDeliveryChannel): ReviewDeliveryTransport {
  return channel === "simulated" ? simulatedReviewTransport : manualReviewTransport;
}
