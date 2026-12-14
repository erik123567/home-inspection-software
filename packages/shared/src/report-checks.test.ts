import { describe, expect, it } from "vitest";
import { checkReport, repairTotals, suggestedCredit } from "./index";

const items = [
  { id: "a", name: "Outlets", section: "Electrical", rating: "deficient" },
  { id: "b", name: "Roof", section: "Roofing", rating: "inspected" },
  { id: "c", name: "Furnace", section: "Heating", rating: null },
];

describe("checkReport", () => {
  it("flags the usual misses, errors first", () => {
    const issues = checkReport(items,
      [{ id: "1", report_item_id: "b", title: "Missing shingles", body: "Several shingles missing.", severity: "deficiency" },
       { id: "2", report_item_id: "c", title: "Comment", body: "x", severity: "info" }],
      [{ report_item_id: "b", kind: "photo", upload_state: "pending" }]);
    expect(issues.map((i) => i.message)).toEqual([
      "Electrical › Outlets is marked deficient but has no comment explaining why.",
      "1 photo hasn't finished uploading.",
      "Heating › Furnace isn't rated.",
      'Roofing › Roof has a deficiency comment but is rated "inspected".',
      'Heating › Furnace: a comment still has the placeholder title "Comment".',
    ]);
  });
  it("groups unrated items by section", () => {
    const many = ["A", "B", "C", "D"].map((n) => ({ id: n, name: n, section: "Exterior", rating: null }));
    expect(checkReport(many, [], [])).toEqual([{ level: "warning", itemId: "A", message: "Exterior: 4 items aren't rated (A, B, C, …)." }]);
  });
  it("passes a clean report", () => {
    expect(checkReport([{ id: "a", name: "Roof", section: "Roofing", rating: "deficient" }],
      [{ id: "1", report_item_id: "a", title: "Missing shingles", body: "x", severity: "safety" }],
      [{ report_item_id: "a", kind: "photo", upload_state: "uploaded" }])).toEqual([]);
  });
});

describe("repairs", () => {
  it("totals credits and cost ranges", () => {
    expect(repairTotals(
      [{ comment_id: "1", action: "repair", credit_cents: null, note: null }, { comment_id: "2", action: "credit", credit_cents: 50000, note: null }, { comment_id: "3", action: "evaluate", credit_cents: null, note: null }],
      { "1": { low: 10000, high: 30000 }, "2": { low: 1, high: 2 } },
    )).toEqual({ credit: 50000, low: 10000, high: 30000, unpriced: 1 });
    expect(suggestedCredit(15000, 40000)).toBe(27500);
    expect(suggestedCredit(null, 1)).toBeNull();
  });
});
