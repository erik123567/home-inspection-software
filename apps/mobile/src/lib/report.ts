import { checkRating, checkReport, type CheckIssue } from "@his/shared";
import { db } from "./powersync/db";
import { nowIso, uuid } from "./ids";
import { supabase, WEB_URL } from "./supabase";

/**
 * Creates the report on the phone from the synced template (works offline).
 * Mirrors public.start_report() on the server.
 */
export async function startReportLocally(inspectionId: string): Promise<string> {
  const existing = await db.getOptional<{ id: string }>("SELECT id FROM reports WHERE inspection_id = ?", [inspectionId]);
  if (existing) return existing.id;
  const insp = await db.get<{ company_id: string; reinspection_of: string | null }>("SELECT company_id, reinspection_of FROM inspections WHERE id = ?", [inspectionId]);
  // Reinspection checklists are built by the office when the job is booked; they arrive with sync.
  if (insp.reinspection_of) throw new Error("This reinspection's checklist hasn't downloaded yet. Connect to the internet and try again.");
  const tmpl =
    (await db.getOptional<{ id: string; version: number }>(
      `SELECT t.id, t.version FROM inspection_services isv JOIN services s ON s.id = isv.service_id JOIN templates t ON t.id = s.template_id
       WHERE isv.inspection_id = ? ORDER BY s.kind, s.sort_order LIMIT 1`, [inspectionId])) ??
    (await db.getOptional<{ id: string; version: number }>("SELECT id, version FROM templates WHERE company_id = ? AND is_active = 1 ORDER BY created_at LIMIT 1", [insp.company_id]));

  const reportId = uuid();
  const cid = insp.company_id;
  await db.writeTransaction(async (tx) => {
    await tx.execute("INSERT INTO reports (id, company_id, inspection_id, template_id, template_version, title, version, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'Home Inspection Report', 1, ?, ?)",
      [reportId, cid, inspectionId, tmpl?.id ?? null, tmpl?.version ?? null, nowIso(), nowIso()]);
    if (!tmpl) return;
    const sections = await tx.getAll<{ id: string; name: string; description: string | null; sort_order: number }>("SELECT * FROM template_sections WHERE template_id = ? ORDER BY sort_order", [tmpl.id]);
    for (const s of sections) {
      const sid = uuid();
      await tx.execute("INSERT INTO report_sections (id, company_id, report_id, template_section_id, name, description, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [sid, cid, reportId, s.id, s.name, s.description, s.sort_order]);
      const items = await tx.getAll<{ id: string; name: string; sort_order: number }>("SELECT id, name, sort_order FROM template_items WHERE section_id = ? ORDER BY sort_order", [s.id]);
      for (const it of items) {
        const iid = uuid();
        await tx.execute("INSERT INTO report_items (id, company_id, report_id, section_id, template_item_id, name, info_values, sort_order) VALUES (?, ?, ?, ?, ?, ?, '{}', ?)",
          [iid, cid, reportId, sid, it.id, it.name, it.sort_order]);
        const defaults = await tx.getAll<{ id: string; title: string; body: string; severity: string; cost_low_cents: number | null; cost_high_cents: number | null; sort_order: number }>(
          "SELECT * FROM comments_library WHERE template_item_id = ? AND is_default = 1", [it.id]);
        for (const c of defaults) {
          await tx.execute(`INSERT INTO item_comments (id, company_id, report_id, report_item_id, library_comment_id, title, body, severity, in_summary, cost_low_cents, cost_high_cents, sort_order)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`, [uuid(), cid, reportId, iid, c.id, c.title, c.body, c.severity, c.cost_low_cents, c.cost_high_cents, c.sort_order]);
        }
      }
    }
    await tx.execute("UPDATE inspections SET status = 'in_progress' WHERE id = ? AND status IN ('requested', 'confirmed')", [inspectionId]);
  });
  return reportId;
}

export async function addLibraryComment(reportId: string, reportItemId: string, companyId: string, lib: { id: string | null; title: string; body: string; severity: string; cost_low_cents: number | null; cost_high_cents: number | null; location?: string | null } | null): Promise<string> {
  const n = await db.get<{ n: number }>("SELECT count(*) AS n FROM item_comments WHERE report_item_id = ?", [reportItemId]);
  const severe = lib && ["deficiency", "safety"].includes(lib.severity);
  const id = uuid();
  await db.execute(`INSERT INTO item_comments (id, company_id, report_id, report_item_id, library_comment_id, title, body, severity, location, in_summary, cost_low_cents, cost_high_cents, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, companyId, reportId, reportItemId, lib?.id ?? null, lib?.title ?? "Comment", lib?.body ?? "", lib?.severity ?? "info", lib?.location ?? null, severe ? 1 : 0, lib?.cost_low_cents ?? null, lib?.cost_high_cents ?? null, n.n]);
  if (severe) await db.execute("UPDATE report_items SET rating = 'deficient' WHERE id = ?", [reportItemId]);
  return id;
}

export type AiSuggestion = {
  id: string; report_item_id: string; library_comment_id: string | null; suggested_title: string | null; suggested_body: string | null;
  severity: string | null; location: string | null; reason: string | null; confidence: number | null;
};

/** Accept adds the suggested comment to the item (works offline); dismiss just records the choice. */
export async function decideSuggestion(sug: AiSuggestion, accept: boolean) {
  await db.execute("UPDATE ai_suggestions SET decision = ?, decided_at = ? WHERE id = ?", [accept ? "accepted" : "rejected", nowIso(), sug.id]);
  if (!accept) return;
  const item = await db.get<{ report_id: string; company_id: string }>("SELECT report_id, company_id FROM report_items WHERE id = ?", [sug.report_item_id]);
  const lib = sug.library_comment_id
    ? await db.getOptional<{ cost_low_cents: number | null; cost_high_cents: number | null }>("SELECT cost_low_cents, cost_high_cents FROM comments_library WHERE id = ?", [sug.library_comment_id])
    : null;
  await addLibraryComment(item.report_id, sug.report_item_id, item.company_id, {
    id: sug.library_comment_id, title: sug.suggested_title ?? "Comment", body: sug.suggested_body ?? "", severity: sug.severity ?? "info",
    cost_low_cents: lib?.cost_low_cents ?? null, cost_high_cents: lib?.cost_high_cents ?? null, location: sug.location,
  });
}

/** Publishing needs a connection: waits for local changes to upload, then calls the server. */
export async function publishReport(reportId: string, inspectionId: string): Promise<{ error?: string }> {
  const pending = await db.getUploadQueueStats();
  if (pending.count > 0) return { error: `Still uploading ${pending.count} change${pending.count === 1 ? "" : "s"}. Try again when you have signal.` };
  const media = await db.get<{ n: number }>("SELECT count(*) AS n FROM media m JOIN reports r ON r.inspection_id = m.inspection_id WHERE r.id = ? AND m.upload_state <> 'uploaded'", [reportId]);
  if (media.n > 0) return { error: `${media.n} photo${media.n === 1 ? " is" : "s are"} still uploading.` };
  if (!WEB_URL) {
    const { error } = await supabase.rpc("publish_report", { p_report_id: reportId });
    return error ? { error: error.message } : {};
  }
  // Through the web app so the client and agent get their "report ready" messages.
  const { data } = await supabase.auth.getSession();
  const res = await fetch(`${WEB_URL}/api/reports/publish`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` },
    body: JSON.stringify({ reportId, inspectionId }),
  }).catch(() => null);
  if (!res) return { error: "No connection." };
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  return res.ok ? {} : { error: body.error ?? `Publish failed (${res.status})` };
}

/** Same pre-publish checks as the web editor, run on the phone's local copy. */
export async function reportIssues(reportId: string): Promise<CheckIssue[]> {
  const rows = await db.getAll<{ id: string; name: string; section: string; rating: string | null; reinspect_status: string | null; reference: string | null }>(
    "SELECT i.id, i.name, s.name AS section, i.rating, i.reinspect_status, i.reference FROM report_items i JOIN report_sections s ON s.id = i.section_id WHERE i.report_id = ? ORDER BY s.sort_order, i.sort_order", [reportId]);
  const comments = await db.getAll<{ id: string; report_item_id: string; title: string; body: string; severity: string }>(
    "SELECT id, report_item_id, title, body, severity FROM item_comments WHERE report_id = ?", [reportId]);
  const media = await db.getAll<{ report_item_id: string | null; kind: string; upload_state: string }>(
    "SELECT m.report_item_id, m.kind, m.upload_state FROM media m JOIN reports r ON r.inspection_id = m.inspection_id WHERE r.id = ?", [reportId]);
  const items = rows.map((r) => ({ id: r.id, name: r.name, section: r.section, rating: checkRating(r) }));
  return checkReport(items, comments, media);
}

/**
 * Reads an equipment data plate from a photo on the device (needs a connection) and adds the
 * equipment details, age and any matching recall to the item as a comment.
 */
export async function readDataPlate(media: { id: string; device_path: string | null }, reportItemId: string): Promise<{ error?: string; title?: string; recallsChecked?: boolean }> {
  if (!WEB_URL) return { error: "The app isn't connected to a server." };
  if (!media.device_path) return { error: "This photo isn't on this device." };
  const { File } = await import("expo-file-system");
  const ext = media.device_path.split(".").pop()?.toLowerCase();
  const mediaType = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
  const image = await new File(media.device_path).base64();
  const { data } = await supabase.auth.getSession();
  if (!data.session) return { error: "Sign in again." };
  const res = await fetch(`${WEB_URL}/api/ai/data-plate`, {
    method: "POST", headers: { Authorization: `Bearer ${data.session.access_token}`, "content-type": "application/json" },
    body: JSON.stringify({ image, mediaType }),
  }).catch(() => null);
  if (!res) return { error: "No connection. Try again when you have signal." };
  const out = await res.json().catch(() => ({})) as { error?: string; comment?: { title: string; body: string; severity: string; caption: string }; recallCheck?: string };
  if (!out.comment) return { error: out.error ?? "Couldn't read the plate." };
  const item = await db.get<{ report_id: string; company_id: string }>("SELECT report_id, company_id FROM report_items WHERE id = ?", [reportItemId]);
  await addLibraryComment(item.report_id, reportItemId, item.company_id, { id: null, ...out.comment, cost_low_cents: null, cost_high_cents: null });
  if (out.comment.severity !== "info") await db.execute("UPDATE item_comments SET in_summary = 1 WHERE report_item_id = ? AND title = ?", [reportItemId, out.comment.title]);
  await db.execute("UPDATE media SET caption = ? WHERE id = ?", [out.comment.caption, media.id]);
  return { title: out.comment.title, recallsChecked: out.recallCheck === "ok" };
}

/** Rewrites a comment per a dictated or typed instruction (needs a connection) and saves it locally. */
export async function reviseComment(c: { id: string; title: string; body: string; severity: string; location: string | null }, instruction: string, itemName: string): Promise<{ error?: string; changed?: string }> {
  if (!WEB_URL) return { error: "The app isn't connected to a server." };
  const { data } = await supabase.auth.getSession();
  if (!data.session) return { error: "Sign in again." };
  const res = await fetch(`${WEB_URL}/api/ai/revise-comment`, {
    method: "POST", headers: { Authorization: `Bearer ${data.session.access_token}`, "content-type": "application/json" },
    body: JSON.stringify({ title: c.title, body: c.body, severity: c.severity, location: c.location, instruction, item: itemName }),
  }).catch(() => null);
  if (!res) return { error: "No connection. Try again when you have signal." };
  const out = await res.json().catch(() => ({})) as { error?: string; revised?: { title: string; body: string; severity: string; location: string | null; changed: string } };
  if (!out.revised) return { error: out.error ?? "Couldn't make that change." };
  const r = out.revised;
  const severe = ["deficiency", "safety"].includes(r.severity);
  await db.execute(`UPDATE item_comments SET title = ?, body = ?, severity = ?, location = ?${severe ? ", in_summary = 1" : ""}, updated_at = ? WHERE id = ?`,
    [r.title, r.body, r.severity, r.location, nowIso(), c.id]);
  return { changed: r.changed };
}
