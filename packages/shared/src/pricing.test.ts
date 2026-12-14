import { describe, expect, it } from "vitest";
import { quote, type PricingRuleInput } from "./pricing";

const home = { id: "s1", name: "Home inspection", basePriceCents: 400_00, durationMinutes: 180 };
const radon = { id: "s2", name: "Radon", basePriceCents: 150_00, durationMinutes: 0 };
const now = new Date("2026-12-14T12:00:00Z");

const rules: PricingRuleInput[] = [
  { id: "r1", name: "Large home", serviceId: "s1", field: "square_feet", operator: "gt", valueNum: 2000,
    adjustType: "per_unit", adjustCents: 25_00, unitSize: 500, adjustMinutes: 0 },
  { id: "r2", name: "Older home", serviceId: "s1", field: "age_years", operator: "gte", valueNum: 50,
    adjustType: "flat", adjustCents: 50_00, adjustMinutes: 30 },
  { id: "r3", name: "Crawlspace", serviceId: null, field: "foundation", operator: "eq", valueText: "crawlspace",
    adjustType: "flat", adjustCents: 35_00, adjustMinutes: 15 },
  { id: "r4", name: "Travel", serviceId: "s1", field: "distance_miles", operator: "between", valueNum: 30, valueNum2: 60,
    adjustType: "flat", adjustCents: 40_00, adjustMinutes: 0 },
];

describe("quote", () => {
  it("returns base prices when no rule matches", () => {
    const q = quote([home, radon], rules, { squareFeet: 1800, yearBuilt: 2010, foundation: "slab" }, now);
    expect(q.subtotalCents).toBe(550_00);
    expect(q.durationMinutes).toBe(180);
  });

  it("applies per-unit, age, foundation and distance rules", () => {
    const q = quote([home], rules, { squareFeet: 3100, yearBuilt: 1960, foundation: "crawlspace", distanceMiles: 45 }, now);
    // 3100 - 2000 = 1100 -> 3 started units of 500 -> $75
    expect(q.lines[0]!.adjustments.map((a) => a.cents)).toEqual([75_00, 50_00, 35_00, 40_00]);
    expect(q.subtotalCents).toBe(600_00);
    expect(q.durationMinutes).toBe(225);
  });

  it("applies company-wide rules to every service", () => {
    const q = quote([home, radon], rules, { foundation: "crawlspace" }, now);
    expect(q.lines[1]!.priceCents).toBe(185_00);
  });

  it("ignores rules whose fact is unknown", () => {
    const q = quote([home], rules, {}, now);
    expect(q.subtotalCents).toBe(400_00);
  });
});
