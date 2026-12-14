"use client";
import { useRef, useState, useTransition, type PointerEvent } from "react";
import { MARKUP_COLORS, parseAnnotations, type Annotations, type Shape } from "@his/shared";
import { MarkupLayer } from "@/components/annotated-photo";
import { Button, ErrorNote, Input } from "@/components/ui";
import { savePhotoMarkup, suggestCaption } from "./actions";

type Tool = "arrow" | "ellipse" | "text";

/** Full-size photo editor: draw arrows, circles and labels, and set the caption. */
export function PhotoMarkup({ media, aiEnabled, onClose, onSaved }: {
  media: { id: string; url: string; caption: string | null; annotations: unknown };
  aiEnabled: boolean;
  onClose: () => void;
  onSaved: (caption: string | null, annotations: Annotations | null) => void;
}) {
  const initial = parseAnnotations(media.annotations);
  const [aspect, setAspect] = useState(initial?.aspect ?? 4 / 3);
  const [shapes, setShapes] = useState<Shape[]>(initial?.shapes ?? []);
  const [draft, setDraft] = useState<Shape | null>(null);
  const [tool, setTool] = useState<Tool>("arrow");
  const [color, setColor] = useState<string>(MARKUP_COLORS[0]);
  const [label, setLabel] = useState("");
  const [caption, setCaption] = useState(media.caption ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  const origin = useRef<{ x: number; y: number } | null>(null);

  const pos = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  };
  const down = (e: PointerEvent) => {
    const p = pos(e);
    if (tool === "text") {
      if (!label.trim()) return setError("Type the label first, then click where it goes.");
      setShapes((s) => [...s, { t: "text", x: p.x, y: p.y, text: label.trim(), c: color }]);
      setLabel(""); setError(null);
      return;
    }
    (e.target as Element).setPointerCapture(e.pointerId);
    origin.current = p;
  };
  const move = (e: PointerEvent) => {
    const o = origin.current;
    if (!o) return;
    const p = pos(e);
    setDraft(tool === "arrow"
      ? { t: "arrow", x1: o.x, y1: o.y, x2: p.x, y2: p.y, c: color }
      : { t: "ellipse", x: Math.min(o.x, p.x), y: Math.min(o.y, p.y), w: Math.abs(p.x - o.x), h: Math.abs(p.y - o.y), c: color });
  };
  const up = () => {
    origin.current = null;
    if (!draft) return;
    const big = draft.t === "arrow" ? Math.hypot(draft.x2 - draft.x1, draft.y2 - draft.y1) > 0.02 : draft.t === "ellipse" && draft.w > 0.01 && draft.h > 0.01;
    if (big) setShapes((s) => [...s, draft]);
    setDraft(null);
  };

  const ai = () => start(async () => {
    const r = await suggestCaption(media.id);
    if (r.error) setError(r.error); else { setCaption(r.caption ?? ""); setError(null); }
  });
  const save = () => start(async () => {
    const a: Annotations | null = shapes.length ? { v: 1, aspect, shapes } : null;
    const r = await savePhotoMarkup(media.id, caption, a);
    if (r.error) return setError(r.error);
    onSaved(caption.trim() || null, a);
  });

  const toolBtn = (t: Tool, text: string) => (
    <button type="button" onClick={() => setTool(t)} aria-pressed={tool === t}
      className={`rounded px-2 py-1 text-sm ${tool === t ? "bg-slate-900 text-white" : "bg-white ring-1 ring-slate-300"}`}>{text}</button>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4" role="dialog" aria-modal="true" aria-label="Mark up photo">
      <div className="flex max-h-full w-full max-w-4xl flex-col gap-3 overflow-auto rounded-lg bg-white p-4 shadow-xl">
        <div className="flex flex-wrap items-center gap-2">
          {toolBtn("arrow", "↗ Arrow")}{toolBtn("ellipse", "◯ Circle")}{toolBtn("text", "T Label")}
          {tool === "text" && <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Label text, then click the photo" className="w-56 py-1 text-sm" />}
          <div className="flex gap-1">{MARKUP_COLORS.map((c) => (
            <button key={c} type="button" onClick={() => setColor(c)} aria-label={`Color ${c}`}
              className={`h-6 w-6 rounded-full ring-2 ${color === c ? "ring-slate-900" : "ring-slate-200"}`} style={{ background: c }} />
          ))}</div>
          <button type="button" onClick={() => setShapes((s) => s.slice(0, -1))} disabled={!shapes.length} className="rounded px-2 py-1 text-sm ring-1 ring-slate-300 disabled:opacity-40">Undo</button>
          <button type="button" onClick={() => setShapes([])} disabled={!shapes.length} className="rounded px-2 py-1 text-sm ring-1 ring-slate-300 disabled:opacity-40">Clear</button>
        </div>
        <div ref={box} className="relative mx-auto w-full touch-none select-none overflow-hidden rounded bg-slate-100" style={{ aspectRatio: aspect, maxHeight: "65vh", maxWidth: `calc(65vh * ${aspect})`, cursor: tool === "text" ? "text" : "crosshair" }}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} data-testid="markup-canvas">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={media.url} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover"
            onLoad={(e) => { const i = e.currentTarget; if (!initial && i.naturalWidth) setAspect(i.naturalWidth / i.naturalHeight); }} />
          <MarkupLayer shapes={draft ? [...shapes, draft] : shapes} aspect={aspect} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Caption (shown under the photo in the report)" className="min-w-0 flex-1" aria-label="Caption" />
          {aiEnabled && <Button variant="secondary" onClick={ai} disabled={pending}>✨ Suggest caption</Button>}
        </div>
        <ErrorNote message={error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={pending}>Cancel</Button>
          <Button onClick={save} disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
        </div>
      </div>
    </div>
  );
}
