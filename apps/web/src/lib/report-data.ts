import "server-only";
import { createAdminClient } from "./supabase/admin";

export async function loadReport(inspectionId: string) {
  const db = createAdminClient();
  const { data: i } = await db.from("inspections").select(`
    id, number, scheduled_start, public_token, reinspection_of,
    companies(name, phone, email, website, address, license_number, timezone, logo_path, brand_color),
    properties(*),
    inspection_contacts(role, contacts(first_name, last_name, email, phone)),
    inspection_inspectors(company_members(display_name, license_number, email, phone))
  `).eq("id", inspectionId).single();
  const { data: report } = await db.from("reports").select("*").eq("inspection_id", inspectionId).maybeSingle();
  if (!i || !report) return null;
  const [sections, items, comments, media, attachments] = await Promise.all([
    db.from("report_sections").select("*").eq("report_id", report.id).order("sort_order"),
    db.from("report_items").select("*").eq("report_id", report.id).order("sort_order"),
    db.from("item_comments").select("*").eq("report_id", report.id).order("sort_order"),
    db.from("media").select("*").eq("inspection_id", inspectionId).eq("upload_state", "uploaded").order("sort_order").order("created_at"),
    db.from("report_attachments").select("id, name, size_bytes, content_type, storage_path").eq("inspection_id", inspectionId).order("created_at"),
  ]);
  const paths = [...(media.data ?? []).map((m) => m.storage_path), ...(attachments.data ?? []).map((a) => a.storage_path)].filter((p): p is string => !!p);
  const { data: signed } = paths.length ? await db.storage.from("inspection-media").createSignedUrls(paths, 3600 * 6) : { data: [] };
  const url = Object.fromEntries((signed ?? []).map((s) => [s.path, s.signedUrl]));
  return {
    inspection: i, report,
    sections: sections.data ?? [], items: items.data ?? [], comments: comments.data ?? [],
    media: (media.data ?? []).map((m) => ({ ...m, url: m.storage_path ? url[m.storage_path] ?? null : null })),
    attachments: (attachments.data ?? []).map(({ storage_path, ...a }) => ({ ...a, url: url[storage_path] ?? null })),
  };
}
export type ReportData = NonNullable<Awaited<ReturnType<typeof loadReport>>>;
