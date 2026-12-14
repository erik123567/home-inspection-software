"use client";
import { useRef, useState, useTransition, type DragEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { checkMove, moveInspection } from "../inspections/actions";

type Pending = { id: string; date: string; time: string; label?: string; conflicts: string[]; error?: string };

/**
 * Drag an inspection card onto another time on the week grid to move it. Cards carry
 * data-job-id and data-grab-offset; hour cells carry data-date and data-hour.
 */
export function RescheduleBoard({ children, hourPx, memberId }: { children: ReactNode; hourPx: number; memberId?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState<Pending | null>(null);
  const [notify, setNotify] = useState(true);
  const [busy, start] = useTransition();
  const grab = useRef(0);
  const [dragging, setDragging] = useState(false);

  function onDragStart(e: DragEvent) {
    const card = (e.target as HTMLElement).closest<HTMLElement>("[data-job-id]");
    if (!card) return;
    e.dataTransfer.setData("text/x-job", card.dataset.jobId!);
    e.dataTransfer.effectAllowed = "move";
    grab.current = e.clientY - card.getBoundingClientRect().top;
    // Let drops land on the hour cells under other cards (after the browser has started the drag).
    setTimeout(() => setDragging(true), 0);
  }
  function onDragOver(e: DragEvent) {
    if (!e.dataTransfer.types.includes("text/x-job")) return;
    const cell = (e.target as HTMLElement).closest<HTMLElement>("[data-hour]");
    if (cell) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; }
  }
  function onDrop(e: DragEvent) {
    const id = e.dataTransfer.getData("text/x-job");
    const cell = (e.target as HTMLElement).closest<HTMLElement>("[data-hour]");
    if (!id || !cell) return;
    e.preventDefault();
    // Place the card's top edge where it was dropped, snapped to 15 minutes.
    const y = e.clientY - grab.current - cell.getBoundingClientRect().top;
    let minutes = Number(cell.dataset.hour) * 60 + Math.round((y / hourPx) * 60 / 15) * 15;
    minutes = Math.max(0, Math.min(23 * 60 + 45, minutes));
    const time = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
    const date = cell.dataset.date!;
    setPending({ id, date, time, conflicts: [] });
    start(async () => {
      const r = await checkMove(id, date, time, memberId);
      setPending({ id, date, time, label: r.label, conflicts: r.conflicts, error: r.error });
    });
  }
  function confirm() {
    if (!pending) return;
    start(async () => {
      const r = await moveInspection(pending.id, pending.date, pending.time, notify, memberId);
      if (r.error) setPending({ ...pending, error: r.error });
      else { setPending(null); router.refresh(); }
    });
  }

  return (
    <div onDragStart={onDragStart} onDragOver={onDragOver} onDrop={(e) => { setDragging(false); onDrop(e); }} onDragEnd={() => setDragging(false)}
      className={dragging ? "[&_[data-job-id]]:pointer-events-none [&_[data-job-id]]:opacity-60" : undefined}>
      {children}
      {pending && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" role="dialog" aria-modal="true" aria-label="Move inspection">
          <div className="w-full max-w-md space-y-4 rounded-lg bg-white p-5 shadow-xl">
            <h2 className="text-lg font-semibold">Move inspection</h2>
            {pending.error ? <p className="text-sm text-red-700">{pending.error}</p>
              : !pending.label ? <p className="text-sm text-slate-500">Checking the schedule…</p>
              : <p className="text-sm text-slate-700">Move {pending.label}?</p>}
            {pending.conflicts.length > 0 && (
              <ul className="space-y-1 rounded-md bg-amber-50 p-3 text-sm text-amber-900">{pending.conflicts.map((c) => <li key={c}>⚠ {c}</li>)}</ul>
            )}
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} /> Tell the client and agent about the new time</label>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setPending(null)} disabled={busy}>Cancel</Button>
              <Button onClick={confirm} disabled={busy || !pending.label || !!pending.error}>{busy && pending.label ? "Moving…" : "Move"}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
