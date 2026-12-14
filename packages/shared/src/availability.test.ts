import { describe, expect, it } from "vitest";
import { openSlots, zonedToUtc, localDate } from "./availability";

const tz = "America/New_York";
const hours = [
  { memberId: "a", weekday: 2, startTime: "08:00", endTime: "17:00" },
  { memberId: "b", weekday: 2, startTime: "12:00", endTime: "17:00" },
];
const base = { date: "2026-12-15", timeZone: tz, durationMinutes: 180, slotMinutes: 60, bufferMinutes: 30,
  leadHours: 0, now: new Date("2026-12-01T00:00:00Z") };

describe("zonedToUtc", () => {
  it("handles standard and daylight time", () => {
    expect(zonedToUtc("2026-12-15", "08:00", tz).toISOString()).toBe("2026-12-15T13:00:00.000Z");
    expect(zonedToUtc("2026-07-15", "08:00", tz).toISOString()).toBe("2026-07-15T12:00:00.000Z");
    expect(localDate(new Date("2026-12-15T04:00:00Z"), tz)).toBe("2026-12-14");
  });
});

describe("openSlots", () => {
  it("lists starts that fit inside working hours", () => {
    const slots = openSlots(hours, [], base);
    // a: 8..14 (7 starts), b: 12..14 (3 starts)
    expect(slots.map((s) => localHour(s.start))).toEqual([8, 9, 10, 11, 12, 13, 14]);
    expect(slots.find((s) => localHour(s.start) === 12)!.memberIds.sort()).toEqual(["a", "b"]);
  });

  it("blocks existing jobs plus buffer", () => {
    const busy = [{ memberId: "a", start: zonedToUtc(base.date, "09:00", tz), end: zonedToUtc(base.date, "12:00", tz) }];
    const slots = openSlots(hours, busy, { ...base, memberIds: ["a"] });
    // job 9-12, buffer 30: next start must be >= 12:30 -> 13:00; before: end+30 <= 9:00 -> none at 8 (8-11 overlaps)
    expect(slots.map((s) => localHour(s.start))).toEqual([13, 14]);
  });

  it("respects lead time and max inspections", () => {
    const now = zonedToUtc(base.date, "10:30", tz);
    expect(openSlots(hours, [], { ...base, now, leadHours: 2, memberIds: ["a"] }).map((s) => localHour(s.start))).toEqual([13, 14]);
    const capped = [{ ...hours[0]!, maxInspections: 1 }];
    const busy = [{ memberId: "a", start: zonedToUtc(base.date, "08:00", tz), end: zonedToUtc(base.date, "09:00", tz) }];
    expect(openSlots(capped, busy, base)).toEqual([]);
  });

  it("returns nothing on days off", () => {
    expect(openSlots(hours, [], { ...base, date: "2026-12-13" })).toEqual([]);
  });
});

function localHour(d: Date) {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(d));
}
