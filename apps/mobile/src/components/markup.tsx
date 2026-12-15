import Svg, { Ellipse, Line, Polygon, Text as SvgText } from "react-native-svg";
import { parseAnnotations, type Shape } from "@his/shared";

const W = 1000;

/** Draws photo markup the same way the web report and PDF do (same 1000-wide coordinate space). */
export function MarkupSvg({ shapes, aspect, width }: { shapes: Shape[]; aspect: number; width: number }) {
  const H = W / aspect;
  const stroke = Math.max(4, W / 160);
  return (
    <Svg width={width} height={width / aspect} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }} pointerEvents="none">
      {shapes.map((s, k) => {
        if (s.t === "arrow") {
          const [x1, y1, x2, y2] = [s.x1 * W, s.y1 * H, s.x2 * W, s.y2 * H];
          const a = Math.atan2(y2 - y1, x2 - x1);
          const L = stroke * 3.5;
          const head = [
            [x2 + Math.cos(a) * stroke, y2 + Math.sin(a) * stroke],
            [x2 - Math.cos(a - 0.5) * L, y2 - Math.sin(a - 0.5) * L],
            [x2 - Math.cos(a + 0.5) * L, y2 - Math.sin(a + 0.5) * L],
          ].map((p) => p.join(",")).join(" ");
          return [
            <Line key={`${k}l`} x1={x1} y1={y1} x2={x2 - Math.cos(a) * L * 0.6} y2={y2 - Math.sin(a) * L * 0.6} stroke={s.c} strokeWidth={stroke} strokeLinecap="round" />,
            <Polygon key={`${k}h`} points={head} fill={s.c} />,
          ];
        }
        if (s.t === "ellipse") {
          return <Ellipse key={k} cx={(s.x + s.w / 2) * W} cy={(s.y + s.h / 2) * H} rx={(s.w / 2) * W} ry={(s.h / 2) * H} fill="none" stroke={s.c} strokeWidth={stroke} />;
        }
        // Outline first, then the fill, so the letters stay readable on any background.
        const t = { x: s.x * W, y: s.y * H + W / 60, fontSize: W / 22, fontWeight: "700" as const };
        return [
          <SvgText key={`${k}o`} {...t} fill="#000" stroke="#000" strokeWidth={W / 125}>{s.text}</SvgText>,
          <SvgText key={`${k}f`} {...t} fill={s.c}>{s.text}</SvgText>,
        ];
      })}
    </Svg>
  );
}

/** Markup stored on a media row (JSON text in the local database). */
export function storedMarkup(raw: string | null | undefined) {
  if (!raw) return null;
  try { return parseAnnotations(JSON.parse(raw)); } catch { return null; }
}
