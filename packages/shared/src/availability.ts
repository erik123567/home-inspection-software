// Open booking slots per inspector, computed from working hours, existing jobs and time off.
// All inputs and outputs are UTC instants; working hours are wall-clock times in the company timezone.

export interface WorkingHours {
  memberId: string;
  weekday: number; // 0 = Sunday
  startTime: string; // "08:00" or "08:00:00"
  endTime: string;
  maxInspections?: number | null;
}

export interface BusyInterval {
  memberId: string;
  start: Date;
  end: Date;
  /** Counts toward maxInspections (true for inspections, false for time off). */
  isInspection?: boolean;
}

export interface SlotQuery {
  date: string; // "YYYY-MM-DD" in the company timezone
  timeZone: string;
  durationMinutes: number;
  slotMinutes: number; // start-time granularity, e.g. 30
  bufferMinutes: number; // travel/cleanup gap required between jobs
  leadHours: number; // earliest bookable = now + leadHours
  now?: Date;
  memberIds?: string[]; // restrict to these inspectors
}

export interface Slot {
  start: Date;
  end: Date;
  memberIds: string[]; // inspectors free for this slot
}

/** Offset (ms) of timeZone from UTC at the given instant. */
function tzOffsetMs(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/** Convert a wall-clock date + time in timeZone to a UTC Date. Handles DST. */
export function zonedToUtc(date: string, time: string, timeZone: string): Date {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const [hh, mm] = time.split(":").map(Number) as [number, number];
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  let utc = guess - tzOffsetMs(new Date(guess), timeZone);
  // Second pass corrects the offset when the guess crossed a DST boundary.
  utc = guess - tzOffsetMs(new Date(utc), timeZone);
  return new Date(utc);
}

/** Weekday (0 = Sunday) of a YYYY-MM-DD calendar date. */
export function weekdayOf(date: string): number {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** YYYY-MM-DD of an instant in timeZone. */
export function localDate(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(instant);
}

const MIN = 60_000;

export function openSlots(hours: WorkingHours[], busy: BusyInterval[], q: SlotQuery): Slot[] {
  const now = q.now ?? new Date();
  const earliest = now.getTime() + q.leadHours * 60 * MIN;
  const weekday = weekdayOf(q.date);
  const byStart = new Map<number, Set<string>>();

  for (const h of hours) {
    if (h.weekday !== weekday) continue;
    if (q.memberIds && !q.memberIds.includes(h.memberId)) continue;
    const dayStart = zonedToUtc(q.date, h.startTime, q.timeZone).getTime();
    const dayEnd = zonedToUtc(q.date, h.endTime, q.timeZone).getTime();
    const mine = busy.filter((b) => b.memberId === h.memberId);

    if (h.maxInspections != null) {
      const booked = mine.filter(
        (b) => b.isInspection !== false && b.start.getTime() < dayEnd && b.end.getTime() > dayStart,
      ).length;
      if (booked >= h.maxInspections) continue;
    }

    for (let s = dayStart; s + q.durationMinutes * MIN <= dayEnd; s += q.slotMinutes * MIN) {
      if (s < earliest) continue;
      const e = s + q.durationMinutes * MIN;
      const clash = mine.some((b) => {
        const pad = b.isInspection === false ? 0 : q.bufferMinutes * MIN;
        return s < b.end.getTime() + pad && e + pad > b.start.getTime();
      });
      if (clash) continue;
      if (!byStart.has(s)) byStart.set(s, new Set());
      byStart.get(s)!.add(h.memberId);
    }
  }

  return [...byStart.entries()]
    .sort(([a], [b]) => a - b)
    .map(([s, ids]) => ({ start: new Date(s), end: new Date(s + q.durationMinutes * MIN), memberIds: [...ids] }));
}
