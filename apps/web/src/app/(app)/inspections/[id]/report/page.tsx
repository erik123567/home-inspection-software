import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getContext } from "@/lib/session";
import { formatAddress } from "@/lib/format";
import { aiConfigured } from "@/lib/ai/match";
import { ReportEditor, type EditorData } from "./report-editor";
import { SummaryEditor } from "./summary-editor";
import { Attachments } from "./attachments";

export const metadata = { title: "Report" };

export default async function ReportPage({ params }: PageProps<"/inspections/[id]/report">) {
  const { id } = await params;
  const { supabase, company } = await getContext();
  const { data: insp } = await supabase.from("inspections").select("id, company_id, status, public_token, properties(street, unit, city, state_code, postal_code)").eq("id", id).maybeSingle();
  if (!insp) notFound();

  const { data: report } = await supabase.from("reports").select("*").eq("inspection_id", id).maybeSingle();
  if (!report) {
    const { error } = await supabase.rpc("start_report", { p_inspection_id: id });
    if (error) throw error;
    redirect(`/inspections/${id}/report`);
  }

  const [sections, items, comments, media, suggestions, voiceNotes, attachments] = await Promise.all([
    supabase.from("report_sections").select("*").eq("report_id", report.id).order("sort_order"),
    supabase.from("report_items").select("*").eq("report_id", report.id).order("sort_order"),
    supabase.from("item_comments").select("*").eq("report_id", report.id).order("sort_order"),
    supabase.from("media").select("*").eq("inspection_id", id).order("sort_order").order("created_at"),
    supabase.from("ai_suggestions").select("*").eq("inspection_id", id).eq("decision", "pending").order("confidence", { ascending: false }),
    supabase.from("voice_notes").select("*").eq("inspection_id", id).order("created_at"),
    supabase.from("report_attachments").select("id, name, size_bytes, content_type, storage_path").eq("inspection_id", id).order("created_at"),
  ]);
  const templateItemIds = (items.data ?? []).map((i) => i.template_item_id).filter((x): x is string => !!x);
  const [library, templateItems] = await Promise.all([
    supabase.from("comments_library").select("*").eq("company_id", company.id).or(`template_item_id.is.null,template_item_id.in.(${templateItemIds.join(",") || "00000000-0000-0000-0000-000000000000"})`).order("sort_order"),
    supabase.from("template_items").select("id, info_fields").in("id", templateItemIds.length ? templateItemIds : ["00000000-0000-0000-0000-000000000000"]),
  ]);
  const paths = [...(media.data ?? []).map((m) => m.storage_path), ...(attachments.data ?? []).map((a) => a.storage_path)].filter((p): p is string => !!p);
  const { data: signed } = paths.length ? await supabase.storage.from("inspection-media").createSignedUrls(paths, 3600) : { data: [] };
  const urlByPath = Object.fromEntries((signed ?? []).map((s) => [s.path, s.signedUrl]));

  const data: EditorData = {
    companyId: company.id,
    inspectionId: id,
    report: report!,
    sections: sections.data ?? [],
    items: items.data ?? [],
    comments: comments.data ?? [],
    media: (media.data ?? []).map((m) => ({ ...m, url: m.storage_path ? urlByPath[m.storage_path] ?? null : null })),
    library: library.data ?? [],
    suggestions: suggestions.data ?? [],
    voiceNotes: voiceNotes.data ?? [],
    aiEnabled: aiConfigured() && company.ai_matching,
    infoFields: Object.fromEntries((templateItems.data ?? []).map((t) => [t.id, (t.info_fields ?? []) as { label: string; options: string[] }[]])),
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link href={`/inspections/${id}`} className="text-sm text-slate-500 hover:underline">← {formatAddress(insp.properties)}</Link>
          <h1 className="text-2xl font-semibold">Report</h1>
        </div>
      </div>
      <SummaryEditor reportId={report!.id} initial={report!.summary_note ?? ""} aiEnabled={data.aiEnabled} />
      <Attachments companyId={company.id} inspectionId={id} initial={(attachments.data ?? []).map((a) => ({ ...a, url: urlByPath[a.storage_path] ?? null }))} />
      <ReportEditor data={data} publicToken={insp.public_token} />
    </div>
  );
}
