import "server-only";
import type { ImportedComment, ImportedContact } from "@his/shared";
import { requireOffice } from "@/lib/session";

const MAX_ROWS = 5000;
const s = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 1e9 ? Math.round(v) : null);
const key = (v: string | null | undefined) => (v ?? "").trim().toLowerCase();
const CONTACT_TYPES = ["client", "agent", "other"] as const;
const SEVERITIES = ["info", "maintenance", "recommendation", "deficiency", "safety"] as const;

async function chunks<T>(rows: T[], size: number, fn: (part: T[]) => Promise<void>) {
  for (let i = 0; i < rows.length; i += size) await fn(rows.slice(i, i + size));
}

export type ContactImportResult = { created: number; updated: number; unchanged: number; agencies: number; error?: string };

/** Adds contacts, matching existing ones by email (or by name and phone when there is no email). Existing contacts only get blank fields filled. */
export async function importContactRows(raw: unknown, dryRun: boolean): Promise<ContactImportResult> {
  const { supabase, company } = await requireOffice();
  if (!Array.isArray(raw)) return { created: 0, updated: 0, unchanged: 0, agencies: 0, error: "Nothing to import." };
  if (raw.length > MAX_ROWS) return { created: 0, updated: 0, unchanged: 0, agencies: 0, error: `Import at most ${MAX_ROWS} rows at a time.` };
  const rows: ImportedContact[] = raw.map((r) => {
    const email = key(s(r?.email, 254));
    return {
      type: (CONTACT_TYPES as readonly string[]).includes(r?.type) ? r.type : "other",
      first_name: s(r?.first_name, 100), last_name: s(r?.last_name, 100),
      email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null,
      phone: s(r?.phone, 40) || null, agency: s(r?.agency, 200) || null,
      license_number: s(r?.license_number, 60) || null, notes: s(r?.notes, 2000) || null,
    };
  }).filter((r) => r.first_name || r.last_name || r.email);

  const { data: existing = [] } = await supabase.from("contacts")
    .select("id, email, first_name, last_name, phone, agency_id, license_number").eq("company_id", company.id).limit(50000);
  const byEmail = new Map((existing ?? []).filter((c) => c.email).map((c) => [key(c.email), c]));
  const digits = (p: string | null) => (p ?? "").replace(/\D/g, "").slice(-10);
  const byNamePhone = new Map((existing ?? []).map((c) => [`${key(c.first_name)}|${key(c.last_name)}|${digits(c.phone)}`, c]));

  const { data: agencyRows } = await supabase.from("agencies").select("id, name").eq("company_id", company.id).limit(20000);
  const agencies = new Map((agencyRows ?? []).map((a) => [key(a.name), a.id]));
  const newAgencies = [...new Set(rows.map((r) => r.agency).filter((a): a is string => !!a && !agencies.has(key(a))).map((a) => a))]
    .filter((a, i, all) => all.findIndex((b) => key(b) === key(a)) === i);

  const seen = new Set<string>();
  const inserts: ImportedContact[] = [];
  const updates: { id: string; patch: Record<string, string> }[] = [];
  let unchanged = 0;
  for (const r of rows) {
    const k = r.email ?? `${key(r.first_name)}|${key(r.last_name)}|${digits(r.phone)}`;
    if (seen.has(k)) { unchanged++; continue; }
    seen.add(k);
    const match = r.email ? byEmail.get(r.email) : byNamePhone.get(k);
    if (!match) { inserts.push(r); continue; }
    const patch: Record<string, string> = {};
    if (!match.phone && r.phone) patch.phone = r.phone;
    if (!match.license_number && r.license_number) patch.license_number = r.license_number;
    if (!match.first_name && r.first_name) patch.first_name = r.first_name;
    if (!match.last_name && r.last_name) patch.last_name = r.last_name;
    if (!match.agency_id && r.agency) patch.agency = r.agency;
    if (Object.keys(patch).length) updates.push({ id: match.id, patch }); else unchanged++;
  }
  const result = { created: inserts.length, updated: updates.length, unchanged, agencies: newAgencies.length };
  if (dryRun) return result;

  await chunks(newAgencies, 500, async (part) => {
    const { data, error } = await supabase.from("agencies").insert(part.map((name) => ({ company_id: company.id, name }))).select("id, name");
    if (error) throw new Error(error.message);
    for (const a of data ?? []) agencies.set(key(a.name), a.id);
  });
  const agencyId = (a: string | null | undefined) => (a ? agencies.get(key(a)) ?? null : null);
  await chunks(inserts, 500, async (part) => {
    const { error } = await supabase.from("contacts").insert(part.map((r) => ({
      company_id: company.id, type: r.type, first_name: r.first_name, last_name: r.last_name, email: r.email, phone: r.phone,
      agency_id: agencyId(r.agency), license_number: r.license_number, notes: r.notes, referral_source: "Import",
    })));
    if (error) throw new Error(error.message);
  });
  for (const u of updates) {
    const { agency, ...rest } = u.patch;
    await supabase.from("contacts").update({ ...rest, ...(agency ? { agency_id: agencyId(agency) } : {}) }).eq("id", u.id);
  }
  return result;
}

export type CommentImportResult = { sections: number; items: number; comments: number; duplicates: number; error?: string };

/** Adds library comments to a template, creating sections and items by name. Comments already in the item (same title and text) are skipped. */
export async function importCommentRows(templateId: string, raw: unknown, dryRun: boolean): Promise<CommentImportResult> {
  const { supabase, company } = await requireOffice();
  const empty = { sections: 0, items: 0, comments: 0, duplicates: 0 };
  const { data: template } = await supabase.from("templates").select("id").eq("id", templateId).eq("company_id", company.id).maybeSingle();
  if (!template) return { ...empty, error: "Template not found." };
  if (!Array.isArray(raw)) return { ...empty, error: "Nothing to import." };
  if (raw.length > MAX_ROWS) return { ...empty, error: `Import at most ${MAX_ROWS} rows at a time.` };
  const rows: ImportedComment[] = raw.map((r) => ({
    section: s(r?.section, 120) || "General", item: s(r?.item, 120) || s(r?.section, 120) || "General",
    title: s(r?.title, 200), body: s(r?.body, 10000),
    severity: (SEVERITIES as readonly string[]).includes(r?.severity) ? r.severity : "info",
    cost_low_cents: n(r?.cost_low_cents), cost_high_cents: n(r?.cost_high_cents), is_default: r?.is_default === true,
  })).filter((r) => r.body);

  const { data: sections } = await supabase.from("template_sections").select("id, name, sort_order").eq("template_id", templateId);
  const sectionIds = new Map((sections ?? []).map((x) => [key(x.name), x.id]));
  const { data: items } = sections?.length
    ? await supabase.from("template_items").select("id, name, section_id, sort_order, comments_library(title, body)").in("section_id", sections.map((x) => x.id))
    : { data: [] };
  const itemIds = new Map((items ?? []).map((i) => [`${i.section_id}|${key(i.name)}`, i.id]));
  const existingComments = new Set((items ?? []).flatMap((i) => i.comments_library.map((c) => `${i.id}|${key(c.title)}|${key(c.body)}`)));

  // Work out what's new, in file order.
  const newSections = [...new Map(rows.filter((r) => !sectionIds.has(key(r.section))).map((r) => [key(r.section), r.section])).values()];
  const pairs = new Map<string, { section: string; item: string }>();
  for (const r of rows) pairs.set(`${key(r.section)}|${key(r.item)}`, { section: r.section, item: r.item });
  const itemKey = (section: string, item: string) => { const sid = sectionIds.get(key(section)); return sid ? `${sid}|${key(item)}` : null; };
  const newItems = [...pairs.values()].filter((p) => { const k = itemKey(p.section, p.item); return !k || !itemIds.has(k); });

  if (dryRun) {
    const seen = new Set<string>(); let comments = 0, duplicates = 0;
    for (const r of rows) {
      const k = itemKey(r.section, r.item); const id = k ? itemIds.get(k) : undefined;
      const ck = `${id ?? `${key(r.section)}|${key(r.item)}`}|${key(r.title)}|${key(r.body)}`;
      if (seen.has(ck) || (id && existingComments.has(`${id}|${key(r.title)}|${key(r.body)}`))) duplicates++; else { seen.add(ck); comments++; }
    }
    return { sections: newSections.length, items: newItems.length, comments, duplicates };
  }

  let order = Math.max(-1, ...(sections ?? []).map((x) => x.sort_order)) + 1;
  if (newSections.length) {
    const { data, error } = await supabase.from("template_sections")
      .insert(newSections.map((name) => ({ company_id: company.id, template_id: templateId, name, sort_order: order++ }))).select("id, name");
    if (error) return { ...empty, error: error.message };
    for (const x of data ?? []) sectionIds.set(key(x.name), x.id);
  }
  const itemOrder = new Map<string, number>();
  for (const i of items ?? []) itemOrder.set(i.section_id, Math.max(itemOrder.get(i.section_id) ?? -1, i.sort_order));
  if (newItems.length) {
    const { data, error } = await supabase.from("template_items").insert(newItems.map((p) => {
      const sid = sectionIds.get(key(p.section))!; const so = (itemOrder.get(sid) ?? -1) + 1; itemOrder.set(sid, so);
      return { company_id: company.id, section_id: sid, name: p.item, sort_order: so };
    })).select("id, name, section_id");
    if (error) return { ...empty, error: error.message };
    for (const i of data ?? []) itemIds.set(`${i.section_id}|${key(i.name)}`, i.id);
  }
  const inserts: Record<string, unknown>[] = [];
  let duplicates = 0;
  const perItem = new Map<string, number>();
  for (const r of rows) {
    const id = itemIds.get(itemKey(r.section, r.item)!)!;
    const ck = `${id}|${key(r.title)}|${key(r.body)}`;
    if (existingComments.has(ck)) { duplicates++; continue; }
    existingComments.add(ck);
    const so = perItem.get(id) ?? 1000; perItem.set(id, so + 1);
    inserts.push({ company_id: company.id, template_item_id: id, title: r.title || r.body.slice(0, 80), body: r.body, severity: r.severity,
      cost_low_cents: r.cost_low_cents, cost_high_cents: r.cost_high_cents, is_default: r.is_default, sort_order: so });
  }
  try {
    await chunks(inserts, 500, async (part) => {
      const { error } = await supabase.from("comments_library").insert(part as never);
      if (error) throw new Error(error.message);
    });
  } catch (e) { return { sections: newSections.length, items: newItems.length, comments: 0, duplicates, error: (e as Error).message }; }
  return { sections: newSections.length, items: newItems.length, comments: inserts.length, duplicates };
}
