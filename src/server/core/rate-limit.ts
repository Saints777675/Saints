import "server-only";
import { ApiError } from "./api";

const MAX_WINDOWS = 1000;

export function minuteLimit(maximum: number) {
  const windows = new Map<string, { until: number; count: number }>();
  return (key: string) => {
    const now = Date.now();
    if (windows.size >= MAX_WINDOWS) {
      for (const [id, state] of windows) {
        if (state.until <= now) windows.delete(id);
      }
    }
    const active = windows.get(key);
    if (active && active.until > now) {
      if (active.count >= maximum) throw new ApiError("rate_limited");
      active.count++;
      return;
    }
    if (windows.size >= MAX_WINDOWS) {
      const oldestKey = windows.keys().next().value;
      if (oldestKey !== undefined) windows.delete(oldestKey);
    }
    windows.set(key, { until: now + 60_000, count: 1 });
  };
}
