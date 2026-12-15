import { Directory, File, Paths } from "expo-file-system";
import { db } from "./powersync/db";
import { supabase, WEB_URL } from "./supabase";
import { nowIso, uuid } from "./ids";

// Photos, video and voice notes are saved on the phone first and uploaded in the background.
// The media row syncs right away (upload_state = pending); the file follows when there is signal.

const mediaDir = () => {
  const d = new Directory(Paths.document, "media");
  if (!d.exists) d.create({ intermediates: true });
  return d;
};

export type Kind = "photo" | "video" | "audio";

export async function saveMedia(opts: {
  companyId: string; inspectionId: string; reportItemId: string | null; sourceUri: string; kind: Kind;
  width?: number | null; height?: number | null; durationMs?: number | null; ext?: string;
}): Promise<string> {
  const id = uuid();
  const ext = (opts.ext ?? opts.sourceUri.split(".").pop() ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const dest = new File(mediaDir(), `${id}.${ext}`);
  new File(opts.sourceUri).copySync(dest);
  const order = await db.getOptional<{ n: number }>("SELECT count(*) AS n FROM media WHERE report_item_id = ?", [opts.reportItemId]);
  await db.execute(
    `INSERT INTO media (id, company_id, inspection_id, report_item_id, kind, storage_path, device_path, upload_state, width, height, duration_ms, taken_at, sort_order, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?)`,
    [id, opts.companyId, opts.inspectionId, opts.reportItemId, opts.kind, `${opts.companyId}/${opts.inspectionId}/${id}.${ext}`,
      dest.uri, opts.width ?? null, opts.height ?? null, opts.durationMs ?? null, nowIso(), order?.n ?? 0, nowIso()],
  );
  void uploadPendingMedia();
  return id;
}

const CONTENT_TYPE: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", heic: "image/heic", mp4: "video/mp4", mov: "video/quicktime", m4a: "audio/mp4", aac: "audio/aac", wav: "audio/wav" };

let running = false;
/** Uploads files for media rows still pending. Safe to call often; runs one pass at a time. */
export async function uploadPendingMedia() {
  if (running) return;
  running = true;
  try {
    let audioUploaded = false;
    const pending = await db.getAll<{ id: string; kind: string; storage_path: string; device_path: string | null }>(
      "SELECT id, kind, storage_path, device_path FROM media WHERE upload_state IN ('pending', 'failed') AND device_path IS NOT NULL ORDER BY created_at LIMIT 20",
    );
    for (const m of pending) {
      const file = new File(m.device_path!);
      if (!file.exists) { await db.execute("UPDATE media SET upload_state = 'failed' WHERE id = ?", [m.id]); continue; }
      const ext = m.storage_path.split(".").pop() ?? "jpg";
      const { error } = await supabase.storage.from("inspection-media")
        .upload(m.storage_path, await file.arrayBuffer(), { contentType: CONTENT_TYPE[ext] ?? "application/octet-stream", upsert: true });
      if (error) {
        // Offline or a server hiccup: leave pending and try again on the next pass.
        if (!/network|fetch|timeout/i.test(error.message)) await db.execute("UPDATE media SET upload_state = 'failed' WHERE id = ?", [m.id]);
        break;
      }
      await db.execute("UPDATE media SET upload_state = 'uploaded' WHERE id = ?", [m.id]);
      if (m.kind === "audio") audioUploaded = true;
    }
    if (audioUploaded) { void requestVoiceNoteMatching(); void import("./capture").then((m) => m.nudgeWaitingSessions()); }
  } finally {
    running = false;
  }
}

export async function deleteMedia(id: string) {
  const m = await db.getOptional<{ device_path: string | null; storage_path: string | null; upload_state: string }>("SELECT device_path, storage_path, upload_state FROM media WHERE id = ?", [id]);
  await db.execute("DELETE FROM media WHERE id = ?", [id]);
  if (m?.device_path) { const f = new File(m.device_path); if (f.exists) f.delete(); }
  if (m?.storage_path && m.upload_state === "uploaded") void supabase.storage.from("inspection-media").remove([m.storage_path]);
}

/**
 * Asks the server to transcribe and match voice notes now, rather than on its next scheduled pass.
 * Waits briefly for the voice note row itself to sync first. Failures are fine: the cron job catches up.
 */
export async function requestVoiceNoteMatching() {
  if (!WEB_URL) return;
  for (let i = 0; i < 10 && (await db.getUploadQueueStats()).count > 0; i++) await new Promise((r) => setTimeout(r, 1000));
  const { data } = await supabase.auth.getSession();
  if (!data.session) return;
  await fetch(`${WEB_URL}/api/ai/voice-notes`, { method: "POST", headers: { Authorization: `Bearer ${data.session.access_token}` } }).catch(() => null);
}
