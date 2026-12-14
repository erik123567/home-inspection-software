"use client";
import { useState, useTransition, type ReactNode } from "react";
import { parseCsv } from "@his/shared";
import { Button, ErrorNote } from "@/components/ui";

type Mapped<R> = { rows: R[]; skipped: number[]; found: string[] };

/**
 * Reads a CSV in the browser, shows what was recognised and a preview, asks the server for a
 * dry run (what's new vs already there), then imports.
 */
export function CsvImport<R, Res extends { error?: string }>({ map, columns, run, summary, done, options }: {
  map: (rows: string[][]) => Mapped<R>;
  columns: [string, (r: R) => ReactNode][];
  run: (json: string, dryRun: boolean) => Promise<Res>;
  summary: (r: Res, dryRun: boolean) => ReactNode;
  done?: ReactNode;
  options?: ReactNode;
}) {
  const [file, setFile] = useState<string>("");
  const [mapped, setMapped] = useState<Mapped<R> | null>(null);
  const [preview, setPreview] = useState<Res | null>(null);
  const [result, setResult] = useState<Res | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  async function load(f: File | undefined) {
    setPreview(null); setResult(null); setError(null); setMapped(null);
    if (!f) return;
    if (f.size > 10_000_000) return setError("That file is over 10 MB. Split it into smaller files.");
    setFile(f.name);
    const m = map(parseCsv(await f.text()));
    if (!m.rows.length) return setError("No rows found. Check that the first row has column names.");
    setMapped(m);
    start(async () => {
      const r = await run(JSON.stringify(m.rows), true);
      if (r.error) setError(r.error); else setPreview(r);
    });
  }

  function commit() {
    if (!mapped) return;
    start(async () => {
      const r = await run(JSON.stringify(mapped.rows), false);
      if (r.error) setError(r.error); else { setResult(r); setMapped(null); setPreview(null); }
    });
  }

  if (result) return (
    <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
      <p className="font-medium">Imported {file}.</p>
      <p>{summary(result, false)}</p>
      {done}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        {options}
        <label className="cursor-pointer rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-700">
          Choose CSV file
          <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => { void load(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {file && <span className="text-sm text-slate-600">{file}</span>}
      </div>
      <ErrorNote message={error} />
      {mapped && (
        <div className="space-y-3">
          <p className="text-xs text-slate-500">Columns used: {mapped.found.join(", ") || "none recognised"}.
            {mapped.skipped.length > 0 && ` ${mapped.skipped.length} empty row${mapped.skipped.length === 1 ? "" : "s"} skipped (line ${mapped.skipped.slice(0, 5).join(", ")}${mapped.skipped.length > 5 ? ", …" : ""}).`}</p>
          <div className="max-h-96 overflow-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-slate-50 text-xs uppercase text-slate-500"><tr>{columns.map(([h]) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">
                {mapped.rows.slice(0, 50).map((r, i) => <tr key={i}>{columns.map(([h, f]) => <td key={h} className="px-3 py-1.5 align-top">{f(r)}</td>)}</tr>)}
              </tbody>
            </table>
          </div>
          {mapped.rows.length > 50 && <p className="text-xs text-slate-500">Showing 50 of {mapped.rows.length} rows.</p>}
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={commit} disabled={pending || !preview}>{pending ? "Working…" : `Import ${mapped.rows.length} rows`}</Button>
            <span className="text-sm text-slate-700">{preview ? summary(preview, true) : pending ? "Checking against what you already have…" : null}</span>
          </div>
        </div>
      )}
    </div>
  );
}
