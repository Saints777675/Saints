export const connectionStatusMaxAgeMs = 120_000;

export interface ConnectionStatus {
  status: "connected" | "disconnected" | "unknown";
  checkedAt: string | null;
  simulated: boolean;
}
