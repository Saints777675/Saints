import type { AgendaReservation, AgendaResource } from "../agenda/agenda-contract";
import type { StudioQuoteRow } from "../commercial/studio-quote-contract";

const DEFAULT_TIME_ZONE = "America/Sao_Paulo";
const DEFAULT_START_HOUR = 8;
const DEFAULT_END_HOUR = 18;
const DEFAULT_MIN_SLOT_MINUTES = 60;
const DAY_MS = 86_400_000;
const THIRTY_MIN_MS = 30 * 60_000;

const ACTIVE_SLOT_STATUSES = new Set(["pending_confirmation", "confirmed", "blocked"]);

export type WeeklyOpenSlot = {
  date: string;
  dayLabel: string;
  resourceId: string;
  resourceName: string;
  startsAt: string;
  endsAt: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  durationLabel: string;
};

export type ComputeWeeklyOpenSlotsInput = {
  resources: AgendaResource[];
  reservations: AgendaReservation[];
  weekDays: string[];
  todayYmd: string;
  nowIso: string;
  timeZone?: string;
  startHour?: number;
  endHour?: number;
  minSlotMinutes?: number;
};

export type ComputeWeeklyOpenSlotsResult = {
  totalOpenSlots: number;
  totalOpenMinutes: number;
  activeBoxCount: number;
  bestSlots: WeeklyOpenSlot[];
};

export type StaleQuoteCandidate = Pick<
  StudioQuoteRow,
  | "id"
  | "title"
  | "contact_id"
  | "status"
  | "quote_sent_at"
  | "quote_decided_at"
  | "client_name"
  | "expires_on"
  | "total_cents"
  | "quote_details"
>;

export type StaleSentQuote<T extends StaleQuoteCandidate = StudioQuoteRow> = {
  quote: T;
  daysWaiting: number;
  sentYmd: string;
};

function localAsUtcMs(ms: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(ms));
  const readPart = (type: string) => Number(parts.find(part => part.type === type)?.value ?? 0);
  return Date.UTC(
    readPart("year"),
    readPart("month") - 1,
    readPart("day"),
    readPart("hour"),
    readPart("minute"),
    readPart("second"),
  );
}

function zonedWallTimeMs(ymd: string, hour: number, minute: number, timeZone: string): number {
  const [year, month, day] = ymd.split("-").map(Number);
  const guess = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let target = guess - (localAsUtcMs(guess, timeZone) - guess);
  target = target - (localAsUtcMs(target, timeZone) - guess);
  return target;
}

function ceilNext30Min(ms: number): number {
  return Math.ceil(ms / THIRTY_MIN_MS) * THIRTY_MIN_MS;
}

function formatDayLabelPtBr(ymd: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "UTC",
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  }).format(new Date(`${ymd}T12:00:00Z`));
}

function formatTimeHm(ms: number, timeZone: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(ms));
}

function formatDurationLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours === 0) return `${mins}min livres`;
  if (mins === 0) return `${hours}h livres`;
  return `${hours}h${String(mins).padStart(2, "0")} livres`;
}

function localYmdFromIso(iso: string, timeZone: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso.slice(0, 10);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(parsed);
  return ["year", "month", "day"]
    .map(key => parts.find(part => part.type === key)?.value ?? "")
    .join("-");
}

export function computeWeeklyOpenSlots(
  input: ComputeWeeklyOpenSlotsInput,
): ComputeWeeklyOpenSlotsResult {
  const timeZone = input.timeZone?.trim() || DEFAULT_TIME_ZONE;
  const startHour = input.startHour ?? DEFAULT_START_HOUR;
  const endHour = input.endHour ?? DEFAULT_END_HOUR;
  const minSlotMinutes = input.minSlotMinutes ?? DEFAULT_MIN_SLOT_MINUTES;
  const minSlotMs = minSlotMinutes * 60_000;
  const parsedNow = Date.parse(input.nowIso);
  const nowMs = Number.isFinite(parsedNow) ? parsedNow : Date.now();

  const activeResources = input.resources
    .filter(resource => resource.active !== false)
    .slice()
    .sort((a, b) => a.display_order - b.display_order || a.name.localeCompare(b.name, "pt-BR"));

  if (activeResources.length === 0 || endHour <= startHour) {
    return {
      totalOpenSlots: 0,
      totalOpenMinutes: 0,
      activeBoxCount: activeResources.length,
      bestSlots: [],
    };
  }

  const busyByResource = new Map<string, Array<[number, number]>>();
  for (const reservation of input.reservations) {
    if (!ACTIVE_SLOT_STATUSES.has(reservation.status)) continue;
    const startMs = Date.parse(reservation.starts_at);
    const endMs = Date.parse(reservation.ends_at);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) continue;
    const list = busyByResource.get(reservation.resource_id) ?? [];
    list.push([startMs, endMs]);
    busyByResource.set(reservation.resource_id, list);
  }

  type RankedSlot = WeeklyOpenSlot & { _displayOrder: number };
  const rankedSlots: RankedSlot[] = [];

  for (const day of input.weekDays) {
    if (day < input.todayYmd) continue;
    const dayStartMs = zonedWallTimeMs(day, startHour, 0, timeZone);
    const dayEndMs = zonedWallTimeMs(day, endHour, 0, timeZone);
    const effectiveStartMs =
      day === input.todayYmd ? Math.max(dayStartMs, ceilNext30Min(nowMs)) : dayStartMs;

    if (effectiveStartMs >= dayEndMs) continue;

    const dayLabel = formatDayLabelPtBr(day);

    for (const resource of activeResources) {
      const clipped: Array<[number, number]> = [];
      for (const [bStart, bEnd] of busyByResource.get(resource.id) ?? []) {
        const start = Math.max(bStart, effectiveStartMs);
        const end = Math.min(bEnd, dayEndMs);
        if (end > start) clipped.push([start, end]);
      }
      clipped.sort((a, b) => a[0] - b[0] || a[1] - b[1]);

      const merged: Array<[number, number]> = [];
      for (const interval of clipped) {
        const last = merged[merged.length - 1];
        if (last && interval[0] <= last[1]) {
          last[1] = Math.max(last[1], interval[1]);
        } else {
          merged.push([interval[0], interval[1]]);
        }
      }

      const pushGap = (gapStartMs: number, gapEndMs: number) => {
        const diffMs = gapEndMs - gapStartMs;
        if (diffMs < minSlotMs) return;
        const durationMinutes = Math.round(diffMs / 60_000);
        rankedSlots.push({
          date: day,
          dayLabel,
          resourceId: resource.id,
          resourceName: resource.name,
          startsAt: new Date(gapStartMs).toISOString(),
          endsAt: new Date(gapEndMs).toISOString(),
          startTime: formatTimeHm(gapStartMs, timeZone),
          endTime: formatTimeHm(gapEndMs, timeZone),
          durationMinutes,
          durationLabel: formatDurationLabel(durationMinutes),
          _displayOrder: resource.display_order,
        });
      };

      let cursor = effectiveStartMs;
      for (const [busyStart, busyEnd] of merged) {
        if (busyStart > cursor) pushGap(cursor, busyStart);
        cursor = Math.max(cursor, busyEnd);
      }
      if (dayEndMs > cursor) pushGap(cursor, dayEndMs);
    }
  }

  rankedSlots.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      b.durationMinutes - a.durationMinutes ||
      a._displayOrder - b._displayOrder ||
      a.startsAt.localeCompare(b.startsAt),
  );

  let totalOpenMinutes = 0;
  const bestSlots: WeeklyOpenSlot[] = rankedSlots.map(({ _displayOrder, ...slot }) => {
    void _displayOrder;
    totalOpenMinutes += slot.durationMinutes;
    return slot;
  });

  return {
    totalOpenSlots: bestSlots.length,
    totalOpenMinutes,
    activeBoxCount: activeResources.length,
    bestSlots,
  };
}

export function filterStaleSentQuotes<T extends StaleQuoteCandidate>(
  quotes: T[],
  options: { minDays?: number; nowMs?: number; timeZone?: string } = {},
): Array<StaleSentQuote<T>> {
  const minDays = options.minDays ?? 3;
  const nowMs = options.nowMs ?? Date.now();
  const timeZone = options.timeZone?.trim() || DEFAULT_TIME_ZONE;
  const thresholdMs = minDays * DAY_MS;

  const stale: Array<{ entry: StaleSentQuote<T>; sentMs: number }> = [];
  for (const quote of quotes) {
    if (quote.status !== "sent" || quote.quote_sent_at === null || quote.quote_decided_at !== null) {
      continue;
    }
    const sentMs = Date.parse(quote.quote_sent_at);
    if (!Number.isFinite(sentMs)) continue;
    const elapsedMs = nowMs - sentMs;
    if (elapsedMs <= thresholdMs) continue;
    const daysWaiting = Math.floor(elapsedMs / DAY_MS);
    stale.push({
      sentMs,
      entry: {
        quote,
        daysWaiting,
        sentYmd: localYmdFromIso(quote.quote_sent_at, timeZone),
      },
    });
  }

  stale.sort((a, b) => a.sentMs - b.sentMs);
  return stale.map(item => item.entry);
}
