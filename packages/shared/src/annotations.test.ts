import { describe, expect, it } from "vitest";
import { parseAnnotations } from "./index";

describe("parseAnnotations", () => {
  it("keeps valid shapes and drops bad ones", () => {
    expect(parseAnnotations({ aspect: 1.33, shapes: [
      { t: "arrow", x1: 0.1, y1: 0.2, x2: 0.5, y2: 0.5, c: "#ef4444" },
      { t: "ellipse", x: 0.2, y: 0.2, w: 0, h: 0.1, c: "#fff" },
      { t: "text", x: 0.3, y: 0.3, text: "  Rot  ", c: "red" },
      { t: "script", x: 1 },
    ] })).toEqual({ v: 1, aspect: 1.33, shapes: [
      { t: "arrow", x1: 0.1, y1: 0.2, x2: 0.5, y2: 0.5, c: "#ef4444" },
      { t: "text", x: 0.3, y: 0.3, text: "Rot", c: "#ef4444" },
    ] });
    expect(parseAnnotations({ shapes: [] })).toBeNull();
  });
});
