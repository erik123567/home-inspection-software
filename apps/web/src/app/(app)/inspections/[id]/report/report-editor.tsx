"use client";
import { useMemo, useRef, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Tables, Enums } from "@his/db";
import { Badge, Button, Input, Select, Textarea } from "@/components/ui";
import { checkRating, checkReport, REINSPECT_STATUS, type CheckIssue, type ReinspectStatus } from "@his/shared";
import type { ReviewIssue } from "@/lib/ai/review";
import { PhotoMarkup } from "./photo-markup";
import { MarkupLayer } from "@/components/annotated-photo";
import { parseAnnotations } from "@his/shared";
import { proofreadReport, publishReport, readPlateFromPhoto, reviseCommentText, suggestComments } from "./actions";

type Media = Tables<"media"> & { url: string | null };
export type EditorData = {
  companyId: string;
  inspectionId: string;
  report: Tables<"reports">;
  sections: Tables<"report_sections">[];
  items: Tables<"report_items">[];
  comments: Tables<"item_comments">[];
  media: Media[];
  library: Tables<"comments_library">[];
  suggestions: Tables<"ai_suggestions">[];
  voiceNotes: Tables<"voice_notes">[];
  aiEnabled: boolean;
  infoFields: Record<string, { label: string; options: string[] }[]>;
};

const RATINGS: { value: Enums<"rating">; label: string; style: string }[] = [
  { value: "inspected", label: "Inspected", style: "bg-emerald-600 text-white" },
  { value: "not_inspected", label: "Not inspected", style: "bg-slate-600 text-white" },
  { value: "not_present", label: "Not present", style: "bg-slate-400 text-white" },
  { value: "deficient", label: "Deficient", style: "bg-rose-600 text-white" },
];

const REINSPECT_STYLE: Record<ReinspectStatus, string> = {
  repaired: "bg-emerald-600 text-white", partially_repaired: "bg-amber-500 text-white",
  not_repaired: "bg-rose-600 text-white", not_accessible: "bg-slate-500 text-white",
};

export const SEVERITY: Record<string, { label: string; style: string }> = {
  info: { label: "Info", style: "bg-slate-100 text-slate-700" },
  maintenance: { label: "Maintenance", style: "bg-sky-100 text-sky-800" },
  recommendation: { label: "Recommendation", style: "bg-amber-100 text-amber-800" },
  deficiency: { label: "Deficiency", style: "bg-rose-100 text-rose-800" },
  safety: { label: "Safety", style: "bg-red-600 text-white" },
};

const uuid = () => crypto.randomUUID();

export function ReportEditor({ data, publicToken }: { data: EditorData; publicToken: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [items, setItems] = useState(data.items);
  const [comments, setComments] = useState(data.comments);
  const [media, setMedia] = useState(data.media);
  const [suggestions, setSuggestions] = useState(data.suggestions);
  const [sectionId, setSectionId] = useState(data.sections[0]?.id ?? "");
  const [saving, setSaving] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [published, setPublished] = useState(data.report.published_at);
  const [publishing, startPublish] = useTransition();
  const [checks, setChecks] = useState<CheckIssue[] | null>(null);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const track = async (p: PromiseLike<{ error: { message: string } | null }>) => {
    setSaving((n) => n + 1);
    const { error } = await p;
    setSaving((n) => n - 1);
    if (error) setError(error.message);
  };
  const debounce = (key: string, fn: () => void) => {
    clearTimeout(timers.current[key]);
    timers.current[key] = setTimeout(fn, 600);
  };

  const updateItem = (id: string, patch: Partial<Tables<"report_items">>, debounced = false) => {
    setItems((all) => all.map((i) => (i.id === id ? { ...i, ...patch } : i)));
    const run = () => track(supabase.from("report_items").update(patch).eq("id", id));
    if (debounced) debounce(`item:${id}:${Object.keys(patch).join()}`, run); else run();
  };
  const updateComment = (id: string, patch: Partial<Tables<"item_comments">>, debounced = false) => {
    setComments((all) => all.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    const run = () => track(supabase.from("item_comments").update(patch).eq("id", id));
    if (debounced) debounce(`comment:${id}:${Object.keys(patch).join()}`, run); else run();
  };
  const addComment = (item: Tables<"report_items">, lib?: Tables<"comments_library">, extra?: Partial<Tables<"item_comments">>) => {
    const row: Tables<"item_comments"> = {
      id: uuid(), company_id: data.companyId, report_id: data.report.id, report_item_id: item.id,
      library_comment_id: lib?.id ?? null, title: lib?.title ?? "Comment", body: lib?.body ?? "", severity: lib?.severity ?? "info",
      location: null, in_summary: lib ? ["deficiency", "safety"].includes(lib.severity) : false,
      cost_low_cents: lib?.cost_low_cents ?? null, cost_high_cents: lib?.cost_high_cents ?? null,
      sort_order: comments.filter((c) => c.report_item_id === item.id).length, created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
      ...extra,
    };
    setComments((all) => [...all, row]);
    const saved = track(supabase.from("item_comments").insert(row));
    if (["deficiency", "safety"].includes(row.severity) && !item.reference && item.rating !== "deficient") updateItem(item.id, { rating: "deficient" });
    return { id: row.id, saved };
  };

  // Data plate: read the photo, add the equipment details (and any recall) as a comment.
  const [plateBusy, setPlateBusy] = useState<string | null>(null);
  const [marking, setMarking] = useState<Media | null>(null);
  const readPlate = async (item: Tables<"report_items">, m: Media) => {
    setPlateBusy(m.id); setError(null);
    const r = await readPlateFromPhoto(m.id);
    setPlateBusy(null);
    if (r.error || !r.comment) return setError(r.error ?? "Couldn't read the plate.");
    addComment(item, undefined, { title: r.comment.title, body: r.comment.body, severity: r.comment.severity, in_summary: r.comment.severity !== "info" });
    setMedia((all) => all.map((x) => (x.id === m.id ? { ...x, caption: r.comment!.caption } : x)));
    track(supabase.from("media").update({ caption: r.comment.caption }).eq("id", m.id));
    if (r.recallCheck === "unavailable") setError("Added the data plate details. The recall database didn't answer, so recalls weren't checked.");
  };

  // AI suggestions: accepting adds the comment (library wording, or the drafted wording) to the item.
  const decide = (sug: Tables<"ai_suggestions">, accept: boolean, itemId?: string) => {
    const item = items.find((i) => i.id === (itemId ?? sug.report_item_id));
    if (accept && !item) return;
    setSuggestions((all) => all.filter((x) => x.id !== sug.id));
    track(supabase.from("ai_suggestions").update({ decision: accept ? "accepted" : "rejected", decided_at: new Date().toISOString(), ...(item && item.id !== sug.report_item_id ? { report_item_id: item.id } : {}) }).eq("id", sug.id));
    if (!accept || !item) return;
    const lib = data.library.find((l) => l.id === sug.library_comment_id);
    const severity = sug.severity ?? lib?.severity ?? "info";
    const added = addComment(item, lib, {
      title: sug.suggested_title ?? lib?.title ?? "Comment",
      body: sug.suggested_body ?? lib?.body ?? "",
      severity,
      location: sug.location,
      in_summary: ["deficiency", "safety"].includes(severity),
    });
    // Photos from a hands-free or rapid-fire session move onto the item, under this comment.
    if (sug.media_ids?.length) {
      setMedia((all) => all.map((m) => (sug.media_ids.includes(m.id) ? { ...m, report_item_id: item.id, item_comment_id: added.id } : m)));
      void added.saved.then(() => track(supabase.from("media").update({ report_item_id: item.id, item_comment_id: added.id }).in("id", sug.media_ids)));
    }
  };
  const unplaced = suggestions.filter((x) => !x.report_item_id || !items.some((i) => i.id === x.report_item_id));
  const removeComment = (id: string) => {
    setComments((all) => all.filter((c) => c.id !== id));
    track(supabase.from("item_comments").delete().eq("id", id));
  };

  const uploadPhotos = async (item: Tables<"report_items">, files: FileList | null) => {
    if (!files) return;
    for (const file of Array.from(files)) {
      const id = uuid();
      const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
      const kind: Enums<"media_kind"> = file.type.startsWith("video") ? "video" : "photo";
      const path = `${data.companyId}/${data.inspectionId}/${id}.${ext}`;
      const local: Media = {
        id, company_id: data.companyId, inspection_id: data.inspectionId, report_item_id: item.id, item_comment_id: null, kind,
        storage_path: path, device_path: null, upload_state: "uploading", width: null, height: null, duration_ms: null, caption: null,
        annotations: null, taken_at: new Date(file.lastModified).toISOString(), sort_order: media.filter((m) => m.report_item_id === item.id).length,
        created_by: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), url: URL.createObjectURL(file),
      };
      setMedia((all) => [...all, local]);
      setSaving((n) => n + 1);
      const up = await supabase.storage.from("inspection-media").upload(path, file, { contentType: file.type, upsert: false });
      const { url, ...row } = local;
      void url;
      const ins = up.error ? { error: up.error } : await supabase.from("media").insert({ ...row, upload_state: "uploaded" });
      setSaving((n) => n - 1);
      if (ins.error) {
        setError(ins.error.message);
        setMedia((all) => all.map((m) => (m.id === id ? { ...m, upload_state: "failed" } : m)));
      } else {
        setMedia((all) => all.map((m) => (m.id === id ? { ...m, upload_state: "uploaded" } : m)));
      }
    }
  };
  const removePhoto = (m: Media) => {
    setMedia((all) => all.filter((x) => x.id !== m.id));
    track(supabase.from("media").delete().eq("id", m.id));
    if (m.storage_path) supabase.storage.from("inspection-media").remove([m.storage_path]);
  };

  const sectionName = (id: string) => data.sections.find((x) => x.id === id)?.name ?? "";
  const runChecks = () => checkReport(
    [...items].sort((a, b) => data.sections.findIndex((x) => x.id === a.section_id) - data.sections.findIndex((x) => x.id === b.section_id) || a.sort_order - b.sort_order)
      .map((i) => ({ id: i.id, name: i.name, section: sectionName(i.section_id), rating: checkRating(i) })),
    comments, media.map((m) => ({ report_item_id: m.report_item_id, kind: m.kind, upload_state: m.upload_state })),
  );
  const publish = () => startPublish(async () => {
    setChecks(null);
    const res = await publishReport(data.inspectionId, data.report.id);
    if (res.error) setError(res.error); else setPublished(new Date().toISOString());
  });
  const jumpTo = (itemId: string | null) => {
    const it = items.find((i) => i.id === itemId);
    if (it) setSectionId(it.section_id);
    setChecks(null);
  };

  const section = data.sections.find((s) => s.id === sectionId);
  const sectionItems = items.filter((i) => i.section_id === sectionId);
  const progress = (sid: string) => {
    const its = items.filter((i) => i.section_id === sid);
    return `${its.filter((i) => i.rating || i.reinspect_status).length}/${its.length}`;
  };
  const defects = comments.filter((c) => ["deficiency", "safety", "recommendation"].includes(c.severity)).length;

  return (
    <div className="grid gap-6 lg:grid-cols-[16rem_1fr]">
      <aside className="space-y-3 lg:sticky lg:top-4 lg:self-start">
        <nav className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          {data.sections.map((s) => (
            <button key={s.id} type="button" onClick={() => setSectionId(s.id)}
              className={`flex w-full items-center justify-between px-3 py-2 text-left text-sm ${s.id === sectionId ? "bg-slate-900 text-white" : "hover:bg-slate-50"}`}>
              <span className="truncate">{s.name}</span><span className="text-xs opacity-70">{progress(s.id)}</span>
            </button>
          ))}
        </nav>
        <div className="rounded-lg border border-slate-200 bg-white p-3 text-sm">
          <p className="text-slate-600">{defects} items for the summary · {media.length} photos</p>
          <p className="mt-1 text-xs text-slate-500">{saving > 0 ? "Saving…" : "All changes saved"}</p>
          {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
          <div className="mt-3 flex flex-col gap-2">
            <a href={`/r/${publicToken}/report?preview=1`} target="_blank" className="text-center text-sm text-slate-700 underline">Preview report</a>
            <Button disabled={publishing || saving > 0} onClick={() => {
              const issues = runChecks();
              if (issues.length || data.aiEnabled) setChecks(issues); else publish();
            }}>{publishing ? "Publishing…" : published ? "Re-publish" : "Publish report"}</Button>
            <button type="button" className="text-xs text-slate-600 underline" onClick={() => setChecks(runChecks())}>Check report</button>
            {published && <p className="text-xs text-emerald-700">Published. The client gets it once the agreement is signed and paid.</p>}
          </div>
        </div>
      </aside>

      {checks && (
        <CheckPanel issues={checks} aiEnabled={data.aiEnabled} reportId={data.report.id} published={!!published}
          onJump={jumpTo} onClose={() => setChecks(null)} onPublish={publish}
          findItem={(label) => items.find((i) => `${sectionName(i.section_id)} › ${i.name}` === label)?.id ?? null} />
      )}

      <section className="space-y-4">
        {unplaced.length > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
            <p className="mb-2 text-sm font-medium text-amber-900">✨ {unplaced.length} finding{unplaced.length === 1 ? "" : "s"} from your walk-through need an item</p>
            <div className="space-y-2">
              {unplaced.map((sug) => <UnplacedFinding key={sug.id} sug={sug} sections={data.sections} items={items} media={media} onDecide={(accept, itemId) => decide(sug, accept, itemId)} />)}
            </div>
          </div>
        )}
        {section?.description && <p className="rounded-md bg-slate-100 p-3 text-xs text-slate-600">{section.description}</p>}
        {sectionItems.map((item) => {
          const itemSuggestions = suggestions.filter((x) => x.report_item_id === item.id);
          const itemNotes = data.voiceNotes.filter((n) => n.report_item_id === item.id && n.source === "voice");
          const itemComments = comments.filter((c) => c.report_item_id === item.id);
          const itemMedia = media.filter((m) => m.report_item_id === item.id);
          const lib = data.library.filter((l) => l.template_item_id === item.template_item_id || !l.template_item_id);
          const fields = item.template_item_id ? data.infoFields[item.template_item_id] ?? [] : [];
          const info = (item.info_values ?? {}) as Record<string, string>;
          return (
            <article key={item.id} className="rounded-lg border border-slate-200 bg-white p-4">
              <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">{item.name}</h3>
                {item.reference ? (
                  <div className="flex flex-wrap gap-1" role="group" aria-label="Reinspection result">
                    {(Object.keys(REINSPECT_STATUS) as ReinspectStatus[]).map((k) => (
                      <button key={k} type="button" aria-pressed={item.reinspect_status === k}
                        onClick={() => updateItem(item.id, { reinspect_status: item.reinspect_status === k ? null : k })}
                        className={`rounded-full px-2.5 py-1 text-xs ${item.reinspect_status === k ? REINSPECT_STYLE[k] : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>{REINSPECT_STATUS[k].label}</button>
                    ))}
                  </div>
                ) : (
                <div className="flex flex-wrap gap-1">
                  {RATINGS.map((r) => (
                    <button key={r.value} type="button" onClick={() => updateItem(item.id, { rating: item.rating === r.value ? null : r.value })}
                      className={`rounded-full px-2.5 py-1 text-xs ${item.rating === r.value ? r.style : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>{r.label}</button>
                  ))}
                </div>
                )}
              </header>
              {item.reference && (
                <div className="mb-3 rounded-md bg-slate-50 p-3 text-sm text-slate-700">
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Original finding</p>
                  <p className="mt-1 whitespace-pre-line">{item.reference}</p>
                </div>
              )}

              {fields.length > 0 && (
                <div className="mb-3 grid gap-2 sm:grid-cols-3">
                  {fields.map((f) => (
                    <label key={f.label} className="text-xs text-slate-600">{f.label}
                      {f.options.length ? (
                        <Select value={info[f.label] ?? ""} className="mt-1 py-1.5" onChange={(e) => updateItem(item.id, { info_values: { ...info, [f.label]: e.target.value } })}>
                          <option value="">—</option>{f.options.map((o) => <option key={o}>{o}</option>)}
                        </Select>
                      ) : (
                        <Input value={info[f.label] ?? ""} className="mt-1 py-1.5" onChange={(e) => updateItem(item.id, { info_values: { ...info, [f.label]: e.target.value } }, true)} />
                      )}
                    </label>
                  ))}
                </div>
              )}

              <div className="space-y-3">
                {itemComments.map((c) => (
                  <div key={c.id} className="rounded-md border border-slate-200 p-3">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <Input value={c.title} onChange={(e) => updateComment(c.id, { title: e.target.value }, true)} className="max-w-xs py-1 font-medium" />
                      <Select value={c.severity} onChange={(e) => updateComment(c.id, { severity: e.target.value as Enums<"comment_severity"> })} className="w-40 py-1">
                        {Object.entries(SEVERITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                      </Select>
                      <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={c.in_summary} onChange={(e) => updateComment(c.id, { in_summary: e.target.checked })} /> Summary</label>
                      <Input placeholder="Location" value={c.location ?? ""} onChange={(e) => updateComment(c.id, { location: e.target.value || null }, true)} className="w-36 py-1" />
                      <button type="button" onClick={() => removeComment(c.id)} className="ml-auto text-xs text-slate-500 hover:text-rose-600">Remove</button>
                    </div>
                    <Textarea value={c.body} onChange={(e) => updateComment(c.id, { body: e.target.value }, true)} rows={3} />
                    {data.aiEnabled && <ReviseBox onRevise={async (instruction) => {
                      const r = await reviseCommentText(c.id, instruction);
                      if (!r.revised) return r.error ?? "Couldn't make that change.";
                      const { changed, ...fields } = r.revised;
                      updateComment(c.id, { ...fields, in_summary: ["deficiency", "safety"].includes(fields.severity) ? true : c.in_summary });
                      return `Done: ${changed}`;
                    }} />}
                  </div>
                ))}
              </div>

              {itemNotes.map((n) => (
                <p key={n.id} className="mt-3 rounded-md bg-slate-50 p-2 text-xs text-slate-600">
                  🎙 {n.transcript ? <>&ldquo;{n.transcript}&rdquo;</> : n.status === "failed" ? "Couldn't transcribe this voice note." : "Voice note waiting to be transcribed…"}
                </p>
              ))}

              {itemSuggestions.length > 0 && (
                <div className="mt-3 space-y-2">
                  {itemSuggestions.map((sug) => <SuggestionCard key={sug.id} sug={sug} fromLibrary={!!sug.library_comment_id} onDecide={(ok) => decide(sug, ok)} />)}
                </div>
              )}

              {data.aiEnabled && (
                <DescribeBox onSubmit={async (text) => {
                  const res = await suggestComments(data.inspectionId, item.id, text);
                  if (res.suggestions) setSuggestions((all) => [...all, ...res.suggestions!]);
                  return res.error ?? (res.suggestions?.length ? null : "No matching comment. Try adding more detail.");
                }} />
              )}

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Select value="" onChange={(e) => {
                  const l = lib.find((x) => x.id === e.target.value);
                  if (e.target.value === "__custom") addComment(item); else if (l) addComment(item, l);
                }} className="w-auto py-1.5 text-xs">
                  <option value="">+ Add comment…</option>
                  {lib.map((l) => <option key={l.id} value={l.id}>[{SEVERITY[l.severity]?.label}] {l.title}</option>)}
                  <option value="__custom">Custom comment</option>
                </Select>
                <label className="cursor-pointer rounded-md border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50">
                  + Photos<input type="file" accept="image/*,video/*" multiple capture="environment" className="hidden" onChange={(e) => { uploadPhotos(item, e.target.files); e.target.value = ""; }} />
                </label>
                <Input placeholder="Notes" value={item.notes ?? ""} onChange={(e) => updateItem(item.id, { notes: e.target.value || null }, true)} className="flex-1 py-1.5 text-xs" />
              </div>

              {itemMedia.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {itemMedia.map((m) => (
                    <div key={m.id} className="group relative h-24 w-32 overflow-hidden rounded-md bg-slate-100">
                      {m.url && (m.kind === "audio"
                        ? <audio src={m.url} controls className="absolute inset-x-1 bottom-1 w-[calc(100%-0.5rem)]" />
                        : m.kind === "video"
                        ? <video src={m.url} className="h-full w-full object-cover" />
                        : <button type="button" onClick={() => setMarking(m)} className="block h-full w-full" aria-label="Mark up photo" title="Mark up and caption">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={m.url} alt={m.caption ?? ""} className="h-full w-full object-cover" />
                            {(() => { const a = parseAnnotations(m.annotations); return a?.shapes.length ? <MarkupLayer shapes={a.shapes} aspect={a.aspect} className="pointer-events-none absolute inset-0 h-full w-full" /> : null; })()}
                          </button>)}
                      {m.upload_state !== "uploaded" && <Badge className="absolute left-1 top-1 bg-white/90 text-slate-700">{m.upload_state}</Badge>}
                      <button type="button" onClick={() => removePhoto(m)} className="absolute right-1 top-1 hidden rounded bg-white/90 px-1 text-xs group-hover:block">✕</button>
                      {data.aiEnabled && m.kind === "photo" && m.upload_state === "uploaded" && (
                        <button type="button" onClick={() => readPlate(item, m)} disabled={plateBusy === m.id}
                          className={`absolute inset-x-1 bottom-1 rounded bg-white/90 px-1 py-0.5 text-[11px] ${plateBusy === m.id ? "block" : "hidden group-hover:block"}`}>
                          {plateBusy === m.id ? "Reading…" : "🔎 Read data plate"}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </article>
          );
        })}
      </section>
      {marking?.url && (
        <PhotoMarkup media={{ id: marking.id, url: marking.url, caption: marking.caption, annotations: marking.annotations }} aiEnabled={data.aiEnabled}
          onClose={() => setMarking(null)}
          onSaved={(caption, annotations) => { setMedia((all) => all.map((x) => (x.id === marking.id ? { ...x, caption, annotations: annotations as never } : x))); setMarking(null); }} />
      )}
    </div>
  );
}

function SuggestionCard({ sug, fromLibrary, onDecide }: { sug: Tables<"ai_suggestions">; fromLibrary: boolean; onDecide: (accept: boolean) => void }) {
  const sev = SEVERITY[sug.severity ?? "info"];
  return (
    <div className="rounded-md border border-violet-200 bg-violet-50/60 p-3">
      <div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
        <span className="font-medium text-violet-700">✨ Suggested</span>
        <span className={`rounded px-1.5 py-0.5 ${sev?.style}`}>{sev?.label}</span>
        <span className="text-slate-500">{fromLibrary ? "From your library" : "New wording"} · {Math.round(Number(sug.confidence ?? 0) * 100)}% sure</span>
        {sug.location && <span className="text-slate-500">· {sug.location}</span>}
      </div>
      <p className="text-sm font-medium">{sug.suggested_title}</p>
      <p className="mt-0.5 line-clamp-3 text-sm text-slate-600">{sug.suggested_body}</p>
      {sug.reason && <p className="mt-1 text-xs text-slate-500">{sug.reason}</p>}
      <div className="mt-2 flex gap-2">
        <Button className="px-3 py-1 text-xs" onClick={() => onDecide(true)}>Add to report</Button>
        <Button variant="secondary" className="px-3 py-1 text-xs" onClick={() => onDecide(false)}>Dismiss</Button>
      </div>
    </div>
  );
}

function DescribeBox({ onSubmit }: { onSubmit: (text: string) => Promise<string | null> }) {
  const [text, setText] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form className="mt-3 flex flex-wrap items-center gap-2" onSubmit={(e) => {
      e.preventDefault();
      start(async () => {
        const err = await onSubmit(text);
        setNote(err);
        if (!err) setText("");
      });
    }}>
      <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="✨ Describe what you see, e.g. “no GFCI at kitchen counter left of sink”" className="flex-1 py-1.5 text-xs" />
      <Button type="submit" variant="secondary" disabled={pending || !text.trim()} className="px-3 py-1.5 text-xs">{pending ? "Matching…" : "Suggest comments"}</Button>
      {note && <p className="w-full text-xs text-slate-500">{note}</p>}
    </form>
  );
}

function CheckPanel({ issues, aiEnabled, reportId, published, onJump, onClose, onPublish, findItem }: {
  issues: CheckIssue[]; aiEnabled: boolean; reportId: string; published: boolean;
  onJump: (itemId: string | null) => void; onClose: () => void; onPublish: () => void; findItem: (label: string) => string | null;
}) {
  const [ai, setAi] = useState<ReviewIssue[] | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [checking, start] = useTransition();
  const errors = issues.filter((i) => i.level === "error").length;
  return (
    <div className="fixed inset-0 z-30 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 sm:p-10" onClick={onClose}>
      <div className="w-full max-w-2xl rounded-xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Before you publish</h2>
            <p className="text-sm text-slate-600">{issues.length === 0 ? "No problems found by the automatic checks." : `${issues.length} thing${issues.length === 1 ? "" : "s"} to look at${errors ? `, ${errors} important` : ""}.`}</p>
          </div>
          <button type="button" onClick={onClose} className="text-sm text-slate-500">Close</button>
        </div>
        {issues.length > 0 && (
          <ul className="mt-3 max-h-72 space-y-1 overflow-y-auto">
            {issues.map((x, n) => (
              <li key={n}>
                <button type="button" onClick={() => onJump(x.itemId)} className="flex w-full gap-2 rounded px-2 py-1 text-left text-sm hover:bg-slate-50">
                  <span>{x.level === "error" ? "⛔" : "⚠️"}</span><span>{x.message}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {aiEnabled && (
          <div className="mt-4 rounded-lg border border-violet-200 bg-violet-50/50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-violet-800">✨ AI proofread</p>
              {!ai && <Button variant="secondary" className="px-3 py-1 text-xs" disabled={checking} onClick={() => start(async () => {
                const res = await proofreadReport(reportId);
                setAiError(res.error ?? null);
                if (res.issues) setAi(res.issues);
              })}>{checking ? "Reading the report…" : "Proofread the report"}</Button>}
            </div>
            <p className="mt-1 text-xs text-slate-600">Catches contradictions, unclear or overstated comments, missing &ldquo;who should fix it&rdquo;, and typos.</p>
            {aiError && <p className="mt-2 text-sm text-rose-700">{aiError}</p>}
            {ai && (ai.length === 0 ? <p className="mt-2 text-sm text-emerald-700">Nothing to fix. It reads well.</p> : (
              <ul className="mt-2 max-h-80 space-y-2 overflow-y-auto">
                {ai.map((x, n) => (
                  <li key={n} className="rounded-md bg-white p-2 text-sm">
                    <button type="button" className="text-left text-xs font-medium text-slate-500 hover:underline" onClick={() => onJump(findItem(x.item))}>
                      {x.item}{x.comment_title ? ` · ${x.comment_title}` : ""} · {x.kind.replace("_", " ")}
                    </button>
                    <p>{x.problem}</p>
                    <p className="text-slate-600">Suggestion: {x.suggestion}</p>
                  </li>
                ))}
              </ul>
            ))}
          </div>
        )}

        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Fix first</Button>
          <Button onClick={onPublish}>{issues.length || (ai && ai.length) ? `${published ? "Re-publish" : "Publish"} anyway` : published ? "Re-publish" : "Publish"}</Button>
        </div>
      </div>
    </div>
  );
}

/** "Change this comment": type or dictate an instruction; the comment is rewritten in place. */
function ReviseBox({ onRevise }: { onRevise: (instruction: string) => Promise<string> }) {
  const [text, setText] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    if (!text.trim()) return;
    setBusy(true); setNote(null);
    const msg = await onRevise(text);
    setBusy(false); setNote(msg);
    if (msg.startsWith("Done")) setText("");
  };
  return (
    <form className="mt-2 flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); void run(); }}>
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder="✨ Change this comment, e.g. “make it a safety issue, it’s by the dryer”"
        aria-label="Change this comment" className="min-w-0 flex-1 rounded-md border border-slate-200 px-2 py-1 text-xs" />
      <button disabled={busy || !text.trim()} className="rounded-md px-2 py-1 text-xs ring-1 ring-slate-300 disabled:opacity-40">{busy ? "Changing…" : "Apply"}</button>
      {note && <span className="w-full text-xs text-slate-500">{note}</span>}
    </form>
  );
}

function UnplacedFinding({ sug, sections, items, media, onDecide }: {
  sug: Tables<"ai_suggestions">; sections: { id: string; name: string }[]; items: Tables<"report_items">[];
  media: { id: string; url: string | null }[]; onDecide: (accept: boolean, itemId?: string) => void;
}) {
  const [itemId, setItemId] = useState("");
  const photos = media.filter((m) => sug.media_ids?.includes(m.id) && m.url);
  return (
    <div className="rounded-md bg-white p-3 text-sm ring-1 ring-amber-200">
      <p className="font-medium">{sug.suggested_title}</p>
      <p className="text-slate-600">{sug.suggested_body}</p>
      {sug.said && <p className="mt-1 text-xs text-slate-500">You said: &ldquo;{sug.said}&rdquo;</p>}
      {photos.length > 0 && <div className="mt-2 flex gap-1">{photos.map((p) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={p.id} src={p.url!} alt="" className="h-12 w-16 rounded object-cover" />
      ))}</div>}
      <div className="mt-2 flex flex-wrap gap-2">
        <select value={itemId} onChange={(e) => setItemId(e.target.value)} aria-label="Item for this finding" className="rounded-md border border-slate-300 px-2 py-1 text-xs">
          <option value="">Choose the item…</option>
          {sections.map((sec) => <optgroup key={sec.id} label={sec.name}>{items.filter((i) => i.section_id === sec.id).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</optgroup>)}
        </select>
        <button type="button" disabled={!itemId} onClick={() => onDecide(true, itemId)} className="rounded-md bg-slate-900 px-2 py-1 text-xs text-white disabled:opacity-40">Add to report</button>
        <button type="button" onClick={() => onDecide(false)} className="rounded-md px-2 py-1 text-xs ring-1 ring-slate-300">Dismiss</button>
      </div>
    </div>
  );
}
