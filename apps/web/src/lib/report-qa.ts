import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadReport } from "@/lib/report-data";
import { aiConfigured } from "@/lib/ai/match";
import { askReport, reportForQa, type QaItem } from "@/lib/ai/ask";
import { formatCents } from "@/lib/format";

const RATING: Record<string, string> = { inspected: "Inspected", not_inspected: "Not inspected", not_present: "Not present", deficient: "Deficient", maintenance: "Maintenance", safety: "Safety" };
const PER_DAY = 40;

export type QaResult = { error?: string; answer?: string; answerable?: boolean; items?: { id: string; label: string }[] };

/** Is the Q&A box offered for this inspection? */
export async function qaEnabled(inspectionId: string) {
  if (!aiConfigured()) return false;
  const { data } = await createAdminClient().from("inspections").select("companies(report_qa)").eq("id", inspectionId).maybeSingle();
  return Boolean(data?.companies?.report_qa);
}

export async function answerQuestion(inspectionId: string, rawQuestion: string, rawHistory: unknown, askedBy: string): Promise<QaResult> {
  const question = rawQuestion.trim().slice(0, 500);
  if (question.length < 3) return { error: "Type a question first." };
  if (!(await qaEnabled(inspectionId))) return { error: "Questions aren't available for this report." };
  const db = createAdminClient();
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const { count } = await db.from("report_questions").select("id", { count: "exact", head: true }).eq("inspection_id", inspectionId).gte("created_at", since);
  if ((count ?? 0) >= PER_DAY) return { error: "That's a lot of questions for one day. Please contact your inspector directly." };

  const data = await loadReport(inspectionId);
  if (!data) return { error: "Report not found." };
  const items: QaItem[] = data.sections.flatMap((sec) => data.items.filter((it) => it.section_id === sec.id).map((it) => ({
    id: it.id, section: sec.name, name: it.name, rating: it.rating ? RATING[it.rating] ?? it.rating : null, notes: it.notes,
    info: Object.entries((it.info_values ?? {}) as Record<string, string>).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join("; "),
    comments: data.comments.filter((c) => c.report_item_id === it.id).map((c) => ({
      title: c.title, body: c.body, severity: c.severity, location: c.location,
      cost: c.cost_low_cents != null && c.cost_high_cents != null ? `${formatCents(c.cost_low_cents)}–${formatCents(c.cost_high_cents)}` : null,
    })),
  })));
  const history = Array.isArray(rawHistory)
    ? rawHistory.slice(-4).flatMap((h) => (typeof h?.q === "string" && typeof h?.a === "string" ? [{ q: h.q.slice(0, 500), a: h.a.slice(0, 2000) }] : []))
    : [];
  try {
    const r = await askReport(reportForQa(data.report.summary_note, items), items, question, history);
    await db.from("report_questions").insert({ company_id: data.report.company_id, inspection_id: inspectionId, asked_by: askedBy.slice(0, 120),
      question, answer: r.answer, answerable: r.answerable, item_ids: r.itemIds });
    return { answer: r.answer, answerable: r.answerable, items: r.itemIds.map((id) => { const it = items.find((x) => x.id === id)!; return { id, label: `${it.section} › ${it.name}` }; }) };
  } catch (e) {
    console.error("report qa", e);
    return { error: "Couldn't answer right now. Try again in a minute, or contact your inspector." };
  }
}
