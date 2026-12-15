import { describe, expect, it } from "vitest";
import { normalizeCode, promoDiscount, promoLabel, promoProblem } from "./promo";

const base = { kind: "percent" as const, value: 10, is_active: true, expires_on: null, max_uses: null, uses: 0 };
describe("promo codes", () => {
  it("computes discounts", () => {
    expect(promoDiscount({ kind: "percent", value: 10 }, 45_000)).toBe(4_500);
    expect(promoDiscount({ kind: "percent", value: 15 }, 33_333)).toBe(5_000);
    expect(promoDiscount({ kind: "amount", value: 5_000 }, 3_000)).toBe(3_000);
  });
  it("checks validity", () => {
    expect(promoProblem(base, "2026-12-15")).toBeNull();
    expect(promoProblem({ ...base, expires_on: "2026-12-14" }, "2026-12-15")).toMatch(/expired/);
    expect(promoProblem({ ...base, max_uses: 2, uses: 2 }, "2026-12-15")).toMatch(/used up/);
    expect(promoProblem(null, "2026-12-15")).toMatch(/isn't valid/);
  });
  it("formats", () => {
    expect(normalizeCode(" spring 25 ")).toBe("SPRING25");
    expect(promoLabel({ kind: "amount", value: 2500 })).toBe("$25 off");
    expect(promoLabel({ kind: "percent", value: 10 })).toBe("10% off");
  });
});
