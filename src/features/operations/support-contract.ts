export type SupportReason = "purchase_intent" | "human_requested" | "out_of_scope" | "classification_unavailable";
export type SupportState = "ai" | "waiting_human" | "human";
export type AlertStatus = "pending" | "claimed" | "delivered" | "failed" | "unknown";

export type SupportEpisode = {
  id: string; reason: SupportReason; queuedAt: string; claimedAt: string | null; closedAt: string | null;
  alertStatus: AlertStatus;
};
export type SupportThread = {
  id: string; label: string; state: SupportState; assigneeId: string | null; assigneeName: string | null;
  revision: number; hotLead: boolean; updatedAt: string; episode: SupportEpisode | null;
};
export type SupportMessage = {id: string; role: "customer" | "assistant" | "human"; body: string; createdAt: string};
export type SupportInbox = {
  threads: SupportThread[];
  selected: (SupportThread & {messages: SupportMessage[]}) | null;
  hasMore: boolean;
};
