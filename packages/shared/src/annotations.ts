// Markup drawn on a photo: arrows, ellipses and text labels. Coordinates are fractions (0..1)
// of the image width and height, so they line up at any display size. `aspect` is width/height
// of the photo, so the overlay can be drawn without stretching text and arrowheads.

export type Shape =
  | { t: "arrow"; x1: number; y1: number; x2: number; y2: number; c: string }
  | { t: "ellipse"; x: number; y: number; w: number; h: number; c: string }
  | { t: "text"; x: number; y: number; text: string; c: string };
export type Annotations = { v: 1; aspect: number; shapes: Shape[] };

export const MARKUP_COLORS = ["#ef4444", "#facc15", "#22c55e", "#3b82f6", "#ffffff"] as const;

const f = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? Math.min(1.5, Math.max(-0.5, n)) : null);
const color = (c: unknown) => (typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c) ? c : "#ef4444");

/** Validates stored or submitted markup; drops anything malformed. */
export function parseAnnotations(raw: unknown): Annotations | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { aspect?: unknown; shapes?: unknown };
  const aspect = typeof r.aspect === "number" && r.aspect > 0.1 && r.aspect < 10 ? r.aspect : null;
  if (!aspect || !Array.isArray(r.shapes)) return null;
  const shapes: Shape[] = [];
  for (const s of r.shapes.slice(0, 50)) {
    if (!s || typeof s !== "object") continue;
    const o = s as Record<string, unknown>;
    if (o.t === "arrow") {
      const [x1, y1, x2, y2] = [f(o.x1), f(o.y1), f(o.x2), f(o.y2)];
      if (x1 != null && y1 != null && x2 != null && y2 != null) shapes.push({ t: "arrow", x1, y1, x2, y2, c: color(o.c) });
    } else if (o.t === "ellipse") {
      const [x, y, w, h] = [f(o.x), f(o.y), f(o.w), f(o.h)];
      if (x != null && y != null && w != null && h != null && w > 0 && h > 0) shapes.push({ t: "ellipse", x, y, w, h, c: color(o.c) });
    } else if (o.t === "text" && typeof o.text === "string" && o.text.trim()) {
      const [x, y] = [f(o.x), f(o.y)];
      if (x != null && y != null) shapes.push({ t: "text", x, y, text: o.text.trim().slice(0, 80), c: color(o.c) });
    }
  }
  return { v: 1, aspect, shapes };
}
