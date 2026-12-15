import { db } from "./powersync/db";
import { supabase, WEB_URL } from "./supabase";
import { nowIso, uuid } from "./ids";
import { saveMedia } from "./media";
import { addLibraryComment } from "./report";

// Hands-free and rapid-fire capture. Everything is saved on the phone first (works offline);
// the server turns the talk into findings once the recordings upload.

export type Mode = "handsfree" | "gallery";

export async function startSession(inspection: { id: string; company_id: string }, mode: Mode) {
  const id = uuid();
  await db.execute("INSERT INTO capture_sessions (id, company_id, inspection_id, mode, status, started_at, created_at) VALUES (?, ?, ?, ?, 'recording', ?, ?)",
    [id, inspection.company_id, inspection.id, mode, nowIso(), nowIso()]);
  return id;
}

/** One recorded clip: saved as an audio file plus a voice note tied to the session (and the photo, in rapid-fire). */
export async function saveClip(opts: { sessionId: string; companyId: string; inspectionId: string; uri: string; startedAt: string; durationMs: number; photoId?: string | null }) {
  if (opts.durationMs < 700) return null; // a tap, not speech
  const mediaId = await saveMedia({ companyId: opts.companyId, inspectionId: opts.inspectionId, reportItemId: null, sourceUri: opts.uri, kind: "audio", durationMs: opts.durationMs, ext: "m4a" });
  const id = uuid();
  await db.execute(`INSERT INTO voice_notes (id, company_id, inspection_id, report_item_id, media_id, status, source, capture_session_id, photo_id, started_at, duration_ms, created_at)
    VALUES (?, ?, ?, NULL, ?, 'pending', 'voice', ?, ?, ?, ?, ?)`,
    [id, opts.companyId, opts.inspectionId, mediaId, opts.sessionId, opts.photoId ?? null, opts.startedAt, opts.durationMs, nowIso()]);
  return id;
}

/** A photo not tied to an item yet: the AI places it with its finding. */
export async function savePhoto(inspection: { id: string; company_id: string }, uri: string, width?: number, height?: number) {
  return saveMedia({ companyId: inspection.company_id, inspectionId: inspection.id, reportItemId: null, sourceUri: uri, kind: "photo", width, height });
}

export async function finishSession(sessionId: string) {
  await db.execute("UPDATE capture_sessions SET status = 'submitted', ended_at = ? WHERE id = ?", [nowIso(), sessionId]);
  void requestProcessing(sessionId);
}

/** Asks the server to process now. Safe to call again; the server's scheduled job also catches up. */
export async function requestProcessing(sessionId: string) {
  if (!WEB_URL) return;
  for (let i = 0; i < 20 && (await db.getUploadQueueStats()).count > 0; i++) await new Promise((r) => setTimeout(r, 1000));
  const { data } = await supabase.auth.getSession();
  if (!data.session) return;
  await fetch(`${WEB_URL}/api/ai/capture`, {
    method: "POST", headers: { Authorization: `Bearer ${data.session.access_token}`, "content-type": "application/json" },
    body: JSON.stringify({ sessionId }),
  }).catch(() => null);
}

/** After recordings finish uploading, nudge any session still waiting on them. */
export async function nudgeWaitingSessions() {
  const waiting = await db.getAll<{ id: string }>("SELECT id FROM capture_sessions WHERE status = 'submitted'");
  for (const w of waiting) await requestProcessing(w.id);
}

export type Finding = {
  id: string; report_item_id: string | null; library_comment_id: string | null; suggested_title: string | null; suggested_body: string | null;
  severity: string | null; location: string | null; confidence: number | null; said: string | null; media_ids: string | null; capture_session_id: string | null;
};

export const photoIds = (f: { media_ids: string | null }): string[] => {
  try { const v = JSON.parse(f.media_ids ?? "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; }
};

/** Adds the finding to its item (or the one the inspector picked) and moves its photos onto the item. */
export async function acceptFinding(f: Finding, itemId?: string) {
  const target = itemId ?? f.report_item_id;
  if (!target) return;
  const item = await db.get<{ report_id: string; company_id: string }>("SELECT report_id, company_id FROM report_items WHERE id = ?", [target]);
  const lib = f.library_comment_id
    ? await db.getOptional<{ cost_low_cents: number | null; cost_high_cents: number | null }>("SELECT cost_low_cents, cost_high_cents FROM comments_library WHERE id = ?", [f.library_comment_id])
    : null;
  const commentId = await addLibraryComment(item.report_id, target, item.company_id, {
    id: f.library_comment_id, title: f.suggested_title ?? "Comment", body: f.suggested_body ?? "", severity: f.severity ?? "info",
    cost_low_cents: lib?.cost_low_cents ?? null, cost_high_cents: lib?.cost_high_cents ?? null, location: f.location,
  });
  for (const m of photoIds(f)) await db.execute("UPDATE media SET report_item_id = ?, item_comment_id = ? WHERE id = ?", [target, commentId, m]);
  await db.execute(`UPDATE ai_suggestions SET decision = 'accepted', decided_at = ?${itemId && itemId !== f.report_item_id ? ", report_item_id = ?" : ""} WHERE id = ?`,
    itemId && itemId !== f.report_item_id ? [nowIso(), itemId, f.id] : [nowIso(), f.id]);
}

export async function dismissFinding(f: { id: string }) {
  await db.execute("UPDATE ai_suggestions SET decision = 'rejected', decided_at = ? WHERE id = ?", [nowIso(), f.id]);
}
