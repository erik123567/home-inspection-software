import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@his/db";
import { aiConfigured } from "./match";
import { transcribe, transcriptionConfigured } from "./transcribe";
import { loadAudio, loadLibrary } from "./voice-notes";
import { placeFindings, type OutlineItem, type TimelineEntry } from "./place";

type DB = SupabaseClient<Database>;
const MAX_ATTEMPTS = 5;
const STALE_MS = 10 * 60 * 1000;
const WINDOW = { handsfree: 15, gallery: 25 }; // clips per model call
const IMAGE_TYPES = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;

/** Processes submitted capture sessions: transcribe every clip, then turn the talk into findings. */
export async function processCaptureSessions(db: DB, opts: { sessionIds?: string[]; companyIds?: string[]; limit?: number } = {}) {
  const result = { ready: 0, waiting: 0, failed: 0, findings: 0 };
  if (!aiConfigured()) return result;
  const staleBefore = new Date(Date.now() - STALE_MS).toISOString();
  let q = db.from("capture_sessions").select("*, companies!inner(ai_matching)").eq("companies.ai_matching", true)
    .lt("attempts", MAX_ATTEMPTS)
    .or(`status.eq.submitted,and(status.eq.processing,updated_at.lt.${staleBefore})`)
    .order("updated_at").limit(opts.limit ?? 5);
  if (opts.sessionIds) q = q.in("id", opts.sessionIds);
  if (opts.companyIds) q = q.in("company_id", opts.companyIds);
  const { data: sessions, error } = await q;
  if (error) throw error;

  for (const row of sessions ?? []) {
    const { companies: _c, ...s } = row;
    void _c;
    // Claim it, so two runs don't both work on it.
    const { data: claimed } = await db.from("capture_sessions").update({ status: "processing", attempts: s.attempts + 1 })
      .eq("id", s.id).eq("updated_at", s.updated_at).select("id");
    if (!claimed?.length) continue;
    try {
      const r = await processOne(db, s);
      if (r === "waiting") {
        await db.from("capture_sessions").update({ status: "submitted", attempts: s.attempts }).eq("id", s.id);
        result.waiting++;
      } else {
        await db.from("capture_sessions").update({ status: "ready", findings: r, error: null }).eq("id", s.id);
        result.ready++; result.findings += r;
      }
    } catch (e) {
      const message = e instanceof Error ? e.message.slice(0, 500) : "failed";
      console.error("capture session", s.id, message);
      await db.from("capture_sessions").update({ status: s.attempts + 1 >= MAX_ATTEMPTS ? "failed" : "submitted", error: message }).eq("id", s.id);
      result.failed++;
    }
  }
  return result;
}

async function processOne(db: DB, s: Tables<"capture_sessions">): Promise<number | "waiting"> {
  const { data: clips } = await db.from("voice_notes").select("*").eq("capture_session_id", s.id).order("started_at").order("created_at");
  // 1. Transcribe. A clip whose recording hasn't uploaded yet means "come back later".
  for (const c of clips ?? []) {
    if (c.inspection_id !== s.inspection_id) throw new Error("Clip belongs to another inspection");
    if (c.transcript != null) continue;
    if (!transcriptionConfigured()) throw new Error("Speech-to-text isn't set up (DEEPGRAM_API_KEY).");
    const audio = await loadAudio(db, c);
    if (!audio) return "waiting";
    c.transcript = await transcribe(audio.bytes, audio.contentType);
    await db.from("voice_notes").update({ transcript: c.transcript, status: "transcribed", error: null }).eq("id", c.id);
  }
  const spoken = (clips ?? []).filter((c) => c.transcript?.trim());

  // 2. The report outline (every item, numbered) and the photos involved.
  const { data: report } = await db.from("reports").select("id").eq("inspection_id", s.inspection_id).maybeSingle();
  if (!report) throw new Error("Start the report before processing a capture session.");
  const [{ data: sections }, { data: items }] = await Promise.all([
    db.from("report_sections").select("id, name, sort_order").eq("report_id", report.id).order("sort_order"),
    db.from("report_items").select("id, section_id, name, sort_order").eq("report_id", report.id).order("sort_order"),
  ]);
  const outline: OutlineItem[] = [];
  for (const sec of sections ?? []) for (const it of (items ?? []).filter((i) => i.section_id === sec.id)) outline.push({ ref: outline.length + 1, id: it.id, section: sec.name, name: it.name });

  let photos: Tables<"media">[] = [];
  if (s.mode === "gallery") {
    const ids = [...new Set(spoken.map((c) => c.photo_id).filter((x): x is string => !!x))];
    photos = ids.length ? (await db.from("media").select("*").in("id", ids).eq("inspection_id", s.inspection_id)).data ?? [] : [];
  } else {
    const from = new Date(new Date(s.started_at).getTime() - 60_000).toISOString();
    const to = new Date(new Date(s.ended_at ?? s.updated_at).getTime() + 60_000).toISOString();
    photos = (await db.from("media").select("*").eq("inspection_id", s.inspection_id).eq("kind", "photo").is("report_item_id", null)
      .gte("taken_at", from).lte("taken_at", to).order("taken_at")).data ?? [];
  }
  const label = new Map(photos.map((p, k) => [p.id, `P${k + 1}`]));
  const byLabel = new Map(photos.map((p, k) => [`P${k + 1}`, p.id]));

  await db.from("ai_suggestions").delete().eq("capture_session_id", s.id).eq("decision", "pending");
  if (!spoken.length) return 0;

  const library = await loadLibrary(db, s.company_id);
  const t0 = new Date(s.started_at).getTime();
  const at = (iso: string | null) => Math.max(0, (iso ? new Date(iso).getTime() : t0) - t0);
  let total = 0;
  const size = WINDOW[s.mode as "handsfree" | "gallery"] ?? 15;
  for (let i = 0; i < spoken.length; i += size) {
    const win = spoken.slice(i, i + size);
    let timeline: TimelineEntry[];
    let images: { label: string; data: string; mediaType: "image/jpeg" | "image/png" | "image/webp" }[] = [];
    if (s.mode === "gallery") {
      timeline = win.flatMap((c): TimelineEntry[] => c.photo_id && label.has(c.photo_id)
        ? [{ at: at(c.started_at), kind: "photo" as const, label: label.get(c.photo_id)!, note: c.transcript! }]
        : [{ at: at(c.started_at), kind: "speech" as const, text: c.transcript! }]);
      images = await loadImages(db, photos.filter((p) => win.some((c) => c.photo_id === p.id)), label);
    } else {
      const start = at(win[0]!.started_at) - 60_000;
      const last = win[win.length - 1]!;
      const end = at(last.started_at) + (last.duration_ms ?? 120_000) + 60_000;
      timeline = [
        ...win.map((c) => ({ at: at(c.started_at), kind: "speech" as const, text: c.transcript! })),
        ...photos.filter((p) => { const t = at(p.taken_at); return t >= start && t <= end; }).map((p) => ({ at: at(p.taken_at), kind: "photo" as const, label: label.get(p.id)! })),
      ].sort((a, b) => a.at - b.at);
    }
    const findings = await placeFindings({ mode: s.mode as "handsfree" | "gallery", library, outline, timeline, images });
    const rows = findings.map((f) => ({
      company_id: s.company_id, inspection_id: s.inspection_id, capture_session_id: s.id,
      report_item_id: f.item_ref ? outline[f.item_ref - 1]!.id : null,
      library_comment_id: f.library_comment_id, suggested_title: f.title, suggested_body: f.body,
      severity: f.severity, location: f.location, confidence: f.confidence, said: f.said,
      media_ids: f.photo_refs.map((r) => byLabel.get(r)).filter((x): x is string => !!x),
      model: "claude-opus-5-5", reason: f.item_ref ? null : "Couldn't tell which item this belongs to",
    }));
    if (rows.length) {
      const { error } = await db.from("ai_suggestions").insert(rows);
      if (error) throw new Error(error.message);
    }
    total += rows.length;
  }
  await db.from("voice_notes").update({ status: "matched" }).eq("capture_session_id", s.id);
  return total;
}

/** Gallery photos go to the model too (up to 25 per pass, each under 3.5 MB). */
async function loadImages(db: DB, photos: Tables<"media">[], label: Map<string, string>) {
  const out: { label: string; data: string; mediaType: "image/jpeg" | "image/png" | "image/webp" }[] = [];
  for (const p of photos) {
    const ext = p.storage_path?.split(".").pop()?.toLowerCase() as keyof typeof IMAGE_TYPES | undefined;
    if (!p.storage_path || !ext || !(ext in IMAGE_TYPES)) continue;
    const { data: blob } = await db.storage.from("inspection-media").download(p.storage_path);
    if (!blob || blob.size > 3_500_000) continue;
    out.push({ label: label.get(p.id)!, data: Buffer.from(await blob.arrayBuffer()).toString("base64"), mediaType: IMAGE_TYPES[ext] });
  }
  return out;
}
