"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import { REPAIR_ACTIONS, repairTotals, suggestedCredit, type RepairAction, type RepairLine } from "@his/shared";
import type { RepairComment } from "@/lib/repairs";
import { Button, Select, Textarea } from "@/components/ui";

const SEV: Record<string, { label: string; cls: string; rank: number }> = {
  safety: { label: "Safety", cls: "bg-red-600 text-white", rank: 0 },
  deficiency: { label: "Deficiency", cls: "bg-rose-100 text-rose-800", rank: 1 },
  recommendation: { label: "Recommendation", cls: "bg-amber-100 text-amber-800", rank: 2 },
  maintenance: { label: "Maintenance", cls: "bg-sky-100 text-sky-800", rank: 3 },
  info: { label: "Info", cls: "bg-slate-100 text-slate-700", rank: 4 },
};
const newLine = (c: RepairComment): RepairLine => ({ comment_id: c.id, action: c.severity === "safety" || c.severity === "deficiency" ? "repair" : "evaluate", credit_cents: null, note: null });
const money = (c: number) => `$${Math.round(c / 100).toLocaleString("en-US")}`;

export function RepairBuilder({ comments, initialLines, initialNotes, save, pdfHref, readOnly, draftKey }: {
  comments: RepairComment[];
  initialLines: RepairLine[];
  initialNotes: string | null;
  save: (lines: RepairLine[], notes: string) => Promise<{ error?: string }>;
  pdfHref: string;
  readOnly?: boolean;
  /** localStorage key where the web report keeps items picked with its "+" buttons. */
  draftKey?: string;
}) {
  const [lines, setLines] = useState<Record<string, RepairLine>>(Object.fromEntries(initialLines.map((l) => [l.comment_id, l])));
  const [notes, setNotes] = useState(initialNotes ?? "");
  const [showMinor, setShowMinor] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, start] = useTransition();

  useEffect(() => {
    if (!draftKey || readOnly) return;
    let ids: string[] = [];
    try { ids = JSON.parse(localStorage.getItem(draftKey) ?? "[]"); } catch { /* ignore */ }
    const add = comments.filter((c) => ids.includes(c.id) && !initialLines.some((l) => l.comment_id === c.id));
    if (!add.length) return;
    /* eslint-disable react-hooks/set-state-in-effect */
    setLines((all) => ({ ...all, ...Object.fromEntries(add.map((c) => [c.id, newLine(c)])) }));
    setDirty(true);
    setStatus(`Added ${add.length} item${add.length === 1 ? "" : "s"} you picked in the report. Save to keep them.`);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [draftKey, readOnly, comments, initialLines]);

  const major = comments.filter((c) => (SEV[c.severity]?.rank ?? 9) <= 2);
  const minor = comments.filter((c) => (SEV[c.severity]?.rank ?? 9) > 2);
  const selected = comments.filter((c) => lines[c.id]).map((c) => lines[c.id]);
  const totals = useMemo(() => repairTotals(selected, Object.fromEntries(comments.map((c) => [c.id, { low: c.cost_low_cents, high: c.cost_high_cents }]))), [selected, comments]);

  const change = (fn: (all: Record<string, RepairLine>) => Record<string, RepairLine>) => { setLines(fn); setDirty(true); setStatus(null); };
  const toggle = (c: RepairComment) => change((all) => {
    const next = { ...all };
    if (next[c.id]) delete next[c.id];
    else next[c.id] = newLine(c);
    return next;
  });
  const patch = (id: string, p: Partial<RepairLine>) => change((all) => ({ ...all, [id]: { ...all[id], ...p } }));

  const row = (c: RepairComment) => {
    const l = lines[c.id];
    const sev = SEV[c.severity];
    return (
      <li key={c.id} className={`rounded-lg border p-3 ${l ? "border-slate-900 bg-white" : "border-slate-200 bg-white"}`}>
        <label className="flex cursor-pointer gap-3">
          <input type="checkbox" className="mt-1 h-4 w-4" checked={!!l} disabled={readOnly} onChange={() => toggle(c)} />
          <div className="min-w-0 flex-1">
            <p className="text-xs text-slate-500">{c.section} › {c.item}{c.location ? ` · ${c.location}` : ""}</p>
            <p className="font-medium"><span className={`mr-2 rounded px-1.5 py-0.5 text-xs ${sev?.cls}`}>{sev?.label}</span>{c.title}</p>
            <p className="mt-0.5 line-clamp-2 text-sm text-slate-600">{c.body}</p>
            {c.cost_low_cents != null && c.cost_high_cents != null && <p className="mt-0.5 text-xs text-slate-500">Typical cost {money(c.cost_low_cents)}–{money(c.cost_high_cents)}</p>}
          </div>
        </label>
        {l && (
          <div className="mt-3 flex flex-wrap items-center gap-2 pl-7">
            <Select value={l.action} disabled={readOnly} className="w-auto py-1.5 text-sm" onChange={(e) => {
              const action = e.target.value as RepairAction;
              patch(c.id, { action, credit_cents: action === "credit" ? l.credit_cents ?? suggestedCredit(c.cost_low_cents, c.cost_high_cents) : null });
            }}>
              {Object.entries(REPAIR_ACTIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
            {l.action === "credit" && (
              <label className="flex items-center gap-1 text-sm">$
                <input type="number" min={0} step={25} disabled={readOnly} className="w-28 rounded-md border border-slate-300 px-2 py-1.5"
                  value={l.credit_cents != null ? l.credit_cents / 100 : ""} onChange={(e) => patch(c.id, { credit_cents: e.target.value === "" ? null : Math.round(Number(e.target.value) * 100) })} />
              </label>
            )}
            <input placeholder="Note (optional)" disabled={readOnly} value={l.note ?? ""} onChange={(e) => patch(c.id, { note: e.target.value || null })}
              className="min-w-48 flex-1 rounded-md border border-slate-300 px-2 py-1.5 text-sm" />
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-6 pb-28">
      <section>
        <h2 className="mb-2 font-semibold">Items worth asking about ({major.length})</h2>
        {major.length ? <ul className="space-y-2">{major.map(row)}</ul> : <p className="text-sm text-slate-600">No safety items, deficiencies or recommendations in this report.</p>}
      </section>
      {minor.length > 0 && (
        <section>
          <button type="button" className="text-sm font-medium underline" onClick={() => setShowMinor((x) => !x)}>
            {showMinor ? "Hide" : "Show"} maintenance and informational items ({minor.length})
          </button>
          {showMinor && <ul className="mt-2 space-y-2">{minor.map(row)}</ul>}
        </section>
      )}
      <section>
        <h2 className="mb-2 font-semibold">Notes for the seller</h2>
        <Textarea rows={3} value={notes} disabled={readOnly} onChange={(e) => { setNotes(e.target.value); setDirty(true); }} placeholder="Anything else, e.g. “All work by licensed contractors with receipts provided before settlement.”" />
      </section>

      <div className="fixed inset-x-0 bottom-0 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-3">
          <div className="mr-auto text-sm">
            <p className="font-medium">{selected.length} item{selected.length === 1 ? "" : "s"} selected</p>
            <p className="text-slate-600">
              {totals.high > 0 && <>Repairs typically {money(totals.low)}–{money(totals.high)}</>}
              {totals.high > 0 && totals.credit > 0 && " · "}
              {totals.credit > 0 && <>Credits {money(totals.credit)}</>}
              {totals.unpriced > 0 && <span className="text-slate-500"> · {totals.unpriced} without a cost estimate</span>}
            </p>
          </div>
          {status && <span className="text-sm text-slate-600">{status}</span>}
          {!readOnly && (
            <Button disabled={saving || !dirty} onClick={() => start(async () => {
              const res = await save(selected, notes);
              setStatus(res.error ?? "Saved");
              if (!res.error) { setDirty(false); if (draftKey) localStorage.removeItem(draftKey); }
            })}>{saving ? "Saving…" : "Save"}</Button>
          )}
          <a href={pdfHref} onClick={(e) => { if (dirty) { e.preventDefault(); setStatus("Save first, then download."); } }}
            className="rounded-md border border-slate-300 px-3.5 py-2 text-sm font-medium">Download PDF</a>
        </div>
      </div>
    </div>
  );
}
