import { describe, expect, it } from "vitest";
import { summarizeBusiness } from "./index";

describe("summarizeBusiness", () => {
  it("adds up revenue, referrals and pay", () => {
    const r = summarizeBusiness([
      { id: "1", totalCents: 50000, paidCents: 50000, source: "online", services: [{ name: "Home inspection", priceCents: 45000 }, { name: "Radon", priceCents: 5000 }],
        agents: [{ id: "a", name: "Alice", agency: "Long & Foster" }], inspectors: [{ id: "e", name: "Erik", payType: "percent", payValue: 40 }] },
      { id: "2", totalCents: 40000, paidCents: 0, source: "office", services: [{ name: "Home Inspection", priceCents: 40000 }],
        agents: [{ id: "a", name: "Alice", agency: "Long & Foster" }, { id: "b", name: "Bob", agency: null }],
        inspectors: [{ id: "e", name: "Erik", payType: "percent", payValue: 40 }, { id: "j", name: "Jo", payType: "flat", payValue: 150 }] },
      { id: "3", totalCents: 30000, paidCents: 10000, source: "online", services: [], agents: [], inspectors: [] },
    ]);
    expect([r.count, r.revenueCents, r.paidCents, r.unpaidCents, r.averageCents, r.noAgent]).toEqual([3, 120000, 60000, 60000, 40000, 1]);
    expect(r.services[0]).toMatchObject({ label: "Home inspection", count: 2, revenueCents: 85000 });
    expect(r.agents.map((a) => [a.label, a.count, a.revenueCents])).toEqual([["Alice", 2, 70000], ["Bob", 1, 20000]]);
    expect(r.agencies[0]).toMatchObject({ label: "Long & Foster", count: 2, revenueCents: 70000 });
    expect(r.inspectors.map((i) => [i.label, i.count, i.revenueCents, i.payCents])).toEqual([["Erik", 2, 70000, 28000], ["Jo", 1, 20000, 15000]]);
  });
});
