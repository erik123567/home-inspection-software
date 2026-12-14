import "server-only";
import { isRepairAction, type RepairLine } from "@his/shared";
import { createAdminClient } from "./supabase/admin";

export type RepairComment = {
  id: string; title: string; body: string; severity: string; location: string | null;
  item: string; section: string; cost_low_cents: number | null; cost_high_cents: number | null;
};

/** Everything the repair builder needs. Callers check access first (token pages use the admin client). */
export async function loadRepairData(inspectionId: string) {
  const db = createAdminClient();
  const { data: i } = await db.from("inspections").select(`
    id, number, scheduled_start, public_token, company_id,
    companies(name, phone, email, timezone, license_number),
    properties(street, unit, city, state_code, postal_code),
    inspection_contacts(role, contacts(first_name, last_name, email, phone, agencies(name)))
  `).eq("id", inspectionId).single();
  const { data: report } = await db.from("reports").select("id").eq("inspection_id", inspectionId).maybeSingle();
  if (!i || !report) return null;
  const [sections, items, comments, request] = await Promise.all([
    db.from("report_sections").select("id, name, sort_order").eq("report_id", report.id).order("sort_order"),
    db.from("report_items").select("id, name, section_id, sort_order").eq("report_id", report.id).order("sort_order"),
    db.from("item_comments").select("id, report_item_id, title, body, severity, location, cost_low_cents, cost_high_cents, sort_order").eq("report_id", report.id),
    db.from("repair_requests").select("*").eq("inspection_id", inspectionId).maybeSingle(),
  ]);
  const sec = new Map((sections.data ?? []).map((s) => [s.id, s]));
  const itm = new Map((items.data ?? []).map((x) => [x.id, x]));
  const order = (c: { report_item_id: string; sort_order: number }) => {
    const it = itm.get(c.report_item_id);
    return [sec.get(it?.section_id ?? "")?.sort_order ?? 0, it?.sort_order ?? 0, c.sort_order];
  };
  const list: RepairComment[] = (comments.data ?? [])
    .sort((a, b) => { const x = order(a), y = order(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; })
    .map((c) => {
      const it = itm.get(c.report_item_id);
      return { id: c.id, title: c.title, body: c.body, severity: c.severity, location: c.location, item: it?.name ?? "",
        section: sec.get(it?.section_id ?? "")?.name ?? "", cost_low_cents: c.cost_low_cents, cost_high_cents: c.cost_high_cents };
    });
  return { inspection: i, comments: list, request: request.data, lines: (request.data?.items ?? []) as RepairLine[] };
}
export type RepairData = NonNullable<Awaited<ReturnType<typeof loadRepairData>>>;

/** Validates and saves the request. Only comments from this inspection's report are kept. */
export async function saveRepairRequest(inspectionId: string, raw: unknown, notes: unknown, updatedBy: string) {
  const db = createAdminClient();
  const { data: insp } = await db.from("inspections").select("company_id").eq("id", inspectionId).single();
  const { data: report } = await db.from("reports").select("id").eq("inspection_id", inspectionId).maybeSingle();
  const reportId = report?.id;
  if (!insp || !reportId) throw new Error("Report not found");
  const { data: valid } = await db.from("item_comments").select("id").eq("report_id", reportId);
  const ok = new Set((valid ?? []).map((v) => v.id));
  const seen = new Set<string>();
  const lines: RepairLine[] = [];
  for (const l of Array.isArray(raw) ? raw.slice(0, 300) : []) {
    if (!l || typeof l !== "object") continue;
    const { comment_id, action, credit_cents, note } = l as Record<string, unknown>;
    if (typeof comment_id !== "string" || !ok.has(comment_id) || seen.has(comment_id) || !isRepairAction(action)) continue;
    seen.add(comment_id);
    const credit = action === "credit" && typeof credit_cents === "number" && Number.isFinite(credit_cents) ? Math.max(0, Math.min(10_000_000_00, Math.round(credit_cents))) : null;
    lines.push({ comment_id, action, credit_cents: credit, note: typeof note === "string" && note.trim() ? note.trim().slice(0, 500) : null });
  }
  const { error } = await db.from("repair_requests").upsert(
    { company_id: insp.company_id, inspection_id: inspectionId, items: lines, notes: typeof notes === "string" ? notes.trim().slice(0, 2000) || null : null, updated_by: updatedBy.slice(0, 120) },
    { onConflict: "inspection_id" },
  );
  if (error) throw error;
  return lines.length;
}
