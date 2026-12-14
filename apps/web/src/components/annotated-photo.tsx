import { parseAnnotations, type Shape } from "@his/shared";

const W = 1000;

/** SVG markup layer, drawn in the photo's own aspect ratio so it lines up exactly. */
export function MarkupLayer({ shapes, aspect, className }: { shapes: Shape[]; aspect: number; className?: string }) {
  const H = W / aspect;
  const stroke = Math.max(4, W / 160);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className ?? "pointer-events-none absolute inset-0 h-full w-full"} aria-hidden>
      <defs>
        {[...new Set(shapes.filter((s) => s.t === "arrow").map((s) => s.c))].map((c) => (
          <marker key={c} id={`ah${c.slice(1)}`} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="3.5" markerHeight="3.5" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill={c} />
          </marker>
        ))}
      </defs>
      {shapes.map((s, k) => s.t === "arrow"
        ? <line key={k} x1={s.x1 * W} y1={s.y1 * H} x2={s.x2 * W} y2={s.y2 * H} stroke={s.c} strokeWidth={stroke} strokeLinecap="round" markerEnd={`url(#ah${s.c.slice(1)})`} style={{ filter: "drop-shadow(0 0 2px rgba(0,0,0,.6))" }} />
        : s.t === "ellipse"
        ? <ellipse key={k} cx={(s.x + s.w / 2) * W} cy={(s.y + s.h / 2) * H} rx={(s.w / 2) * W} ry={(s.h / 2) * H} fill="none" stroke={s.c} strokeWidth={stroke} style={{ filter: "drop-shadow(0 0 2px rgba(0,0,0,.6))" }} />
        : <text key={k} x={s.x * W} y={s.y * H} fill={s.c} fontSize={W / 22} fontWeight={700} fontFamily="system-ui, sans-serif" stroke="#000" strokeWidth={W / 250} paintOrder="stroke" dominantBaseline="middle">{s.text}</text>)}
    </svg>
  );
}

/** A report photo with its markup. Annotated photos keep their own shape so the markup isn't cropped. */
export function AnnotatedPhoto({ url, annotations, alt, className }: { url: string; annotations: unknown; alt: string; className?: string }) {
  const a = parseAnnotations(annotations);
  if (!a?.shapes.length) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt={alt} className={className ?? "aspect-[4/3] w-full rounded object-cover"} />;
  }
  return (
    <div className="relative w-full overflow-hidden rounded" style={{ aspectRatio: a.aspect }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt={alt} className="absolute inset-0 h-full w-full object-cover" />
      <MarkupLayer shapes={a.shapes} aspect={a.aspect} />
    </div>
  );
}
