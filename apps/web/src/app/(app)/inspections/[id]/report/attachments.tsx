"use client";
import { useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export type Attachment = { id: string; name: string; size_bytes: number | null; content_type: string | null; storage_path: string; url: string | null };

const MAX = 50 * 1024 * 1024;
const size = (n: number | null) => n == null ? "" : n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;

/** Files that go with the report: radon results, sewer scope video, WDI form, invoices from specialists. */
export function Attachments({ companyId, inspectionId, initial }: { companyId: string; inspectionId: string; initial: Attachment[] }) {
  const supabase = useMemo(() => createClient(), []);
  const [files, setFiles] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const upload = async (list: FileList | null) => {
    setError(null);
    for (const f of Array.from(list ?? [])) {
      if (f.size > MAX) { setError(`${f.name} is over 50 MB.`); continue; }
      setBusy(`Uploading ${f.name}…`);
      const safe = f.name.replace(/[^\w.\-]+/g, "_").slice(-80);
      const path = `${companyId}/${inspectionId}/files/${crypto.randomUUID()}-${safe}`;
      const up = await supabase.storage.from("inspection-media").upload(path, f, { contentType: f.type || "application/octet-stream" });
      if (up.error) { setError(`${f.name}: ${up.error.message}`); continue; }
      const { data, error: e } = await supabase.from("report_attachments").insert({
        company_id: companyId, inspection_id: inspectionId, name: f.name.slice(0, 200), storage_path: path, content_type: f.type || null, size_bytes: f.size,
      }).select("id, name, size_bytes, content_type, storage_path").single();
      if (e || !data) { setError(`${f.name}: ${e?.message ?? "could not save"}`); await supabase.storage.from("inspection-media").remove([path]); continue; }
      const { data: s } = await supabase.storage.from("inspection-media").createSignedUrl(path, 3600);
      setFiles((all) => [...all, { ...data, url: s?.signedUrl ?? null }]);
    }
    setBusy(null);
    if (input.current) input.current.value = "";
  };

  const remove = async (a: Attachment) => {
    if (!confirmRemove(a.name)) return;
    const { error: e } = await supabase.from("report_attachments").delete().eq("id", a.id);
    if (e) return setError(e.message);
    await supabase.storage.from("inspection-media").remove([a.storage_path]);
    setFiles((all) => all.filter((x) => x.id !== a.id));
  };

  return (
    <section className="mb-6 rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold">Attachments</h2>
          <p className="text-sm text-slate-500">Radon results, sewer scope video, WDI form, anything else the client should get with the report.</p>
        </div>
        <label className="cursor-pointer rounded-md border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-50">
          Add files
          <input ref={input} type="file" multiple className="sr-only" onChange={(e) => upload(e.target.files)} aria-label="Add attachment files" />
        </label>
      </div>
      {busy && <p className="mt-2 text-sm text-slate-600">{busy}</p>}
      {error && <p className="mt-2 text-sm text-rose-700">{error}</p>}
      {files.length > 0 && (
        <ul className="mt-3 divide-y divide-slate-100 text-sm">
          {files.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3 py-2">
              <a href={a.url ?? undefined} target="_blank" rel="noreferrer" className="min-w-0 truncate font-medium hover:underline">📎 {a.name}</a>
              <span className="flex shrink-0 items-center gap-3 text-slate-500">{size(a.size_bytes)}
                <button type="button" onClick={() => remove(a)} className="text-rose-700 hover:underline" aria-label={`Remove ${a.name}`}>Remove</button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// A native confirm is fine here: removing deletes the file for the client too.
function confirmRemove(name: string) {
  return typeof window === "undefined" ? false : window.confirm(`Remove ${name}? The client won't see it anymore.`);
}
