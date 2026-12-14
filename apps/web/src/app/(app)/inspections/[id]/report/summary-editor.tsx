"use client";
import { useState, useTransition } from "react";
import { Button, Card, ErrorNote } from "@/components/ui";
import { draftReportSummary, saveReportSummary } from "./actions";

/** The overview at the top of the report: written by the inspector, optionally drafted by AI. */
export function SummaryEditor({ reportId, initial, aiEnabled }: { reportId: string; initial: string; aiEnabled: boolean }) {
  const [text, setText] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [drafting, setDrafting] = useState(false);

  const draft = () => {
    if (text.trim() && !window.confirm("Replace the current summary with an AI draft?")) return;
    setDrafting(true); setError(null);
    start(async () => {
      const r = await draftReportSummary(reportId);
      setDrafting(false);
      if (r.error) setError(r.error); else setText(r.text ?? "");
    });
  };
  const save = () => start(async () => {
    const r = await saveReportSummary(reportId, text);
    if (r.error) setError(r.error); else { setSaved(text); setError(null); }
  });

  return (
    <Card title="Report summary" className="mb-4" actions={aiEnabled && (
      <Button variant="secondary" onClick={draft} disabled={pending}>{drafting ? "Drafting…" : "✨ Draft from findings"}</Button>
    )}>
      <p className="mb-2 text-sm text-slate-500">Shown at the top of the report, above the list of significant items. Optional.</p>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={text ? Math.min(14, text.split("\n").length + 2) : 3}
        placeholder="Overall, the home is in good condition for its age. The main items to address are…"
        className="w-full rounded-md border border-slate-300 p-2 text-sm" aria-label="Report summary" />
      <ErrorNote message={error} />
      <div className="mt-2 flex items-center gap-3">
        <Button onClick={save} disabled={pending || text === saved}>Save summary</Button>
        {text === saved && saved && <span className="text-sm text-emerald-700">Saved</span>}
        {text !== saved && <span className="text-sm text-amber-700">Not saved yet{drafting ? "" : ". Review the draft, then save."}</span>}
      </div>
    </Card>
  );
}
