import { describe, expect, it } from "vitest";
import { inServiceArea, parseServiceZips } from "./service-area";

describe("service area", () => {
  it("parses ZIPs and prefixes, dropping junk", () => {
    expect(parseServiceZips("21204, 21286\n212* abc 2120 21204")).toEqual(["21204", "21286", "212*"]);
  });
  it("matches", () => {
    expect(inServiceArea([], "90210")).toBe(true);
    expect(inServiceArea(["21204"], "21204-1234")).toBe(true);
    expect(inServiceArea(["212*"], "21230")).toBe(true);
    expect(inServiceArea(["212*"], "20850")).toBe(false);
    expect(inServiceArea(["21204"], "")).toBe(false);
  });
});
