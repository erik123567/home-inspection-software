import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@his/db";
import { AI_MODEL, aiConfigured, matchNote, type LibraryEntry } from "./match";
import { transcribe, transcriptionConfigured } from "./transcribe";

type DB = SupabaseClient<Database>;
type Note = Tables<"voice_notes">;

const MAX_ATTEMPTS = 5;
const STALE_MS = 10 * 60 * 1000; // a 'processing' note older than this was abandoned (crash, timeout)

const CONTENT_TYPE: Record<string, string> = { m4a: "audio/mp4", mp4: "audio/mp4", aac: "audio/aac", wav: "audio/wav", webm: "audio/webm", mp3: "audio/mpeg", caf: "audio/x-caf" };

/**
 * Works through voice notes waiting for AI: transcribe the audio (if needed), then match the
 * transcript to the company's comment library and save the suggestions for the inspector to accept.
 * Safe to run from the cron job and on demand at the same time: each note is claimed first.
 */
export async function processVoiceNotes(db: DB, opts: { companyIds?: string[]; noteIds?: string[]; limit?: number } = {}) {
  const result = { processed: 0, suggestions: 0, waiting: 0, errors: [] as string[] };
  if (!aiConfigured()) return result;

  const staleBefore = new Date(Date.now() - STALE_MS).toISOString();
  let q = db.from("voice_notes")
    .select("*, companies!inner(ai_matching)")
    .eq("companies.ai_matching", true)
    .is("capture_session_id", null) // clips of a hands-free or rapid-fire session are handled in capture.ts
    .lt("attempts", MAX_ATTEMPTS)
    .or(`status.in.(pending,transcribed),and(status.eq.processing,updated_at.lt.${staleBefore})`)
    .order("created_at")
    .limit(opts.limit ?? 10);
  // Without speech-to-text, only typed notes (which already have text) can be matched.
  if (!transcriptionConfigured()) q = q.not("transcript", "is", null);
  if (opts.companyIds) q = q.in("company_id", opts.companyIds);
  if (opts.noteIds) q = q.in("id", opts.noteIds);
  const { data: notes, error } = await q;
  if (error) throw error;

  const libraries = new Map<string, LibraryEntry[]>();
  for (const row of notes ?? []) {
    const { companies, ...note } = row;
    void companies;
    // Claim it: only succeeds if nobody touched the row since we read it.
    const { data: claimed } = await db.from("voice_notes")
      .update({ status: "processing", attempts: note.attempts + 1 })
      .eq("id", note.id).eq("updated_at", note.updated_at).select("id");
    if (!claimed?.length) continue;

    try {
      const outcome = await processOne(db, note, libraries);
      if (outcome === "waiting") result.waiting++;
      else { result.processed++; result.suggestions += outcome; }
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      result.errors.push(`${note.id}: ${message}`);
      const failed = note.attempts + 1 >= MAX_ATTEMPTS;
      const { data: now } = await db.from("voice_notes").select("transcript").eq("id", note.id).maybeSingle();
      await db.from("voice_notes").update({ status: failed ? "failed" : now?.transcript ? "transcribed" : "pending", error: message }).eq("id", note.id);
    }
  }
  return result;
}

async function processOne(db: DB, note: Note, libraries: Map<string, LibraryEntry[]>): Promise<number | "waiting"> {
  let transcript = note.transcript;

  if (!transcript) {
    const audio = await loadAudio(db, note);
    if (!audio) {
      // The phone hasn't uploaded the recording yet. Put it back without spending an attempt.
      await db.from("voice_notes").update({ status: "pending", attempts: note.attempts }).eq("id", note.id);
      return "waiting";
    }
    transcript = await transcribe(audio.bytes, audio.contentType);
    await db.from("voice_notes").update({ transcript, status: "transcribed", error: null }).eq("id", note.id);
  }

  if (!transcript.trim() || !note.report_item_id) {
    await db.from("voice_notes").update({ status: "matched", error: transcript.trim() ? null : "No speech detected" }).eq("id", note.id);
    return 0;
  }

  // Rows come from devices, so check they hang together before using the company's library:
  // the item must be in this inspection's report, and the inspection in the note's company.
  const { data: item } = await db.from("report_items")
    .select("name, report_sections(name), reports!inner(inspection_id, inspections!inner(company_id))")
    .eq("id", note.report_item_id).maybeSingle();
  if (!item || item.reports.inspection_id !== note.inspection_id || item.reports.inspections.company_id !== note.company_id) {
    throw new Error("Report item not found");
  }
  if (!libraries.has(note.company_id)) libraries.set(note.company_id, await loadLibrary(db, note.company_id));

  const { suggestions } = await matchNote({
    library: libraries.get(note.company_id)!,
    item: { section: item.report_sections?.name ?? "", name: item.name },
    transcript,
  });

  // Re-running a note (after a timeout) replaces its earlier, undecided suggestions.
  await db.from("ai_suggestions").delete().eq("voice_note_id", note.id).eq("decision", "pending");
  if (suggestions.length) {
    const { error } = await db.from("ai_suggestions").insert(
      suggestions.map((s) => ({
        company_id: note.company_id,
        inspection_id: note.inspection_id,
        voice_note_id: note.id,
        report_item_id: note.report_item_id,
        library_comment_id: s.library_comment_id,
        suggested_title: s.title,
        suggested_body: s.body,
        severity: s.severity,
        location: s.location,
        reason: s.reason,
        confidence: Math.round(s.confidence * 1000) / 1000,
        model: AI_MODEL,
      })),
    );
    if (error) throw error;
  }
  await db.from("voice_notes").update({ status: "matched", error: null }).eq("id", note.id);
  return suggestions.length;
}

export async function loadAudio(db: DB, note: Note) {
  if (!note.media_id) throw new Error("Voice note has no recording");
  const { data: media } = await db.from("media").select("storage_path, inspection_id").eq("id", note.media_id).maybeSingle();
  if (media && media.inspection_id !== note.inspection_id) throw new Error("Recording belongs to another inspection");
  if (!media?.storage_path) return null;
  const { data: blob, error } = await db.storage.from("inspection-media").download(media.storage_path);
  if (error || !blob) return null;
  const ext = media.storage_path.split(".").pop()?.toLowerCase() ?? "m4a";
  return { bytes: await blob.arrayBuffer(), contentType: CONTENT_TYPE[ext] ?? blob.type ?? "audio/mp4" };
}

/** The company's whole library in a fixed order, so the prompt prefix stays identical and caches. */
export async function loadLibrary(db: DB, companyId: string): Promise<LibraryEntry[]> {
  const { data, error } = await db.from("comments_library")
    .select("id, title, body, severity, sort_order, template_items(name, sort_order, template_sections(name, sort_order))")
    .eq("company_id", companyId);
  if (error) throw error;
  const rows = (data ?? []).map((c) => {
    const ti = c.template_items;
    const ts = ti?.template_sections;
    return {
      entry: { id: c.id, title: c.title, body: c.body, severity: c.severity, item: ti ? `${ts?.name ?? ""} › ${ti.name}` : null } satisfies LibraryEntry,
      key: [ti ? 0 : 1, ts?.sort_order ?? 0, ti?.sort_order ?? 0, c.sort_order, c.id] as const,
    };
  });
  rows.sort((a, b) => {
    for (let i = 0; i < a.key.length; i++) {
      if (a.key[i] < b.key[i]) return -1;
      if (a.key[i] > b.key[i]) return 1;
    }
    return 0;
  });
  return rows.map((r) => r.entry);
}
