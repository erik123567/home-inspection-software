import { describe, expect, it } from "vitest";
import { checkRating, reinspectCounts } from "./reinspection";

describe("reinspection", () => {
  it("maps statuses to ratings for the checks", () => {
    expect(checkRating({ rating: "inspected" })).toBe("inspected");
    expect(checkRating({ rating: null, reference: "x" })).toBeNull();
    expect(checkRating({ rating: null, reference: "x", reinspect_status: "not_repaired" })).toBe("deficient");
    expect(checkRating({ rating: null, reference: "x", reinspect_status: "repaired" })).toBe("inspected");
  });
  it("counts statuses, skipping regular items", () => {
    const c = reinspectCounts([{ reference: "a", reinspect_status: "repaired" }, { reference: "b" }, { reinspect_status: null }]);
    expect(c.repaired).toBe(1);
    expect(c.unmarked).toBe(1);
  });
});
