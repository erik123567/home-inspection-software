import { describe, expect, it } from "vitest";
import { buildIcs, utf8Length } from "./index";

describe("buildIcs", () => {
  it("writes escaped, folded events in UTC", () => {
    const ics = buildIcs("Erik's jobs", [{
      uid: "abc@his", start: new Date("2026-12-15T14:00:00Z"), end: new Date("2026-12-15T17:00:00Z"),
      summary: "Inspection: 12 Main St, Towson", location: "12 Main St, Towson, MD 21204",
      description: "Client: Pat Buyer; 410-555-1111\nGate code 1234. " + "x".repeat(80),
    }], new Date("2026-12-14T00:00:00Z"));
    expect(ics).toContain("DTSTART:20261215T140000Z\r\n");
    expect(ics).toContain("SUMMARY:Inspection: 12 Main St\\, Towson\r\n");
    expect(ics).toContain("DESCRIPTION:Client: Pat Buyer\; 410-555-1111\\nGate code");
    for (const line of ics.split("\r\n")) expect(utf8Length(line)).toBeLessThanOrEqual(75);
    expect(utf8Length("é€😀")).toBe(9);
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n") && ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
});
