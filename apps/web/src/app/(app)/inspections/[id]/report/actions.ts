"use server";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { getContext } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { enqueueForTrigger, sendDue } from "@/lib/messaging";
import { aiConfigured } from "@/lib/ai/match";
import { processVoiceNotes } from "@/lib/ai/voice-notes";
import { draftSummary } from "@/lib/ai/summary";
import { plateComment, type PlateResult } from "@/lib/ai/plate-comment";
import { captionPhoto } from "@/lib/ai/caption";
import { reviseComment, type RevisedComment } from "@/lib/ai/revise";
import { parseAnnotations } from "@his/shared";
import { reportAsText, reviewReport, type ReviewIssue } from "@/lib/ai/review";
import type { Tables } from "@his/db";

export async function publishReport(inspectionId: string, reportId: string): Promise<{ error?: string }> {
  const { supabase } = await getContext();
  const { data: version, error } = await supabase.rpc("publish_report", { p_report_id: reportId });
  if (error) return { error: error.message };
  if (version === 1) {
    after(async () => {
      const db = createAdminClient();
      await enqueueForTrigger(db, inspectionId, "published");
      await sendDue(db);
    });
  }
  revalidatePath(`/inspections/${inspectionId}`);
  return {};
}

/**
 * "Describe what you see": the inspector types a quick note on an item and gets comments
 * matched from their library (or drafted in the same voice) to accept or dismiss.
 */
export async function suggestComments(inspectionId: string, reportItemId: string, text: string): Promise<{ error?: string; suggestions?: Tables<"ai_suggestions">[] }> {
  const { supabase, company, userId } = await getContext();
  if (!aiConfigured()) return { error: "AI matching isn't set up yet (needs an Anthropic API key on the server)." };
  if (!company.ai_matching) return { error: "AI matching is turned off in Settings." };
  const transcript = text.trim().slice(0, 4000);
  if (!transcript) return { error: "Type a note first." };

  const { data: note, error } = await supabase.from("voice_notes")
    .insert({ company_id: company.id, inspection_id: inspectionId, report_item_id: reportItemId, transcript, source: "typed", status: "transcribed", created_by: userId })
    .select("id").single();
  if (error) return { error: error.message };

  const run = await processVoiceNotes(createAdminClient(), { noteIds: [note.id], limit: 1 });
  if (run.errors.length) return { error: "Couldn't get suggestions right now. Try again in a minute." };
  const { data: suggestions } = await supabase.from("ai_suggestions").select("*").eq("voice_note_id", note.id).order("confidence", { ascending: false });
  return { suggestions: suggestions ?? [] };
}

/** AI proofread of the whole report before publishing. */
export async function proofreadReport(reportId: string): Promise<{ error?: string; issues?: ReviewIssue[] }> {
  const { supabase } = await getContext();
  if (!aiConfigured()) return { error: "AI isn't set up yet (needs an Anthropic API key on the server)." };
  const [sections, items, comments] = await Promise.all([
    supabase.from("report_sections").select("id, name").eq("report_id", reportId).order("sort_order"),
    supabase.from("report_items").select("id, section_id, name, rating, info_values, notes").eq("report_id", reportId).order("sort_order"),
    supabase.from("item_comments").select("report_item_id, title, body, severity, location").eq("report_id", reportId).order("sort_order"),
  ]);
  if (!sections.data?.length) return { error: "Report not found" };
  const text = reportAsText(sections.data, items.data ?? [], comments.data ?? []);
  if (!text.trim()) return { issues: [] };
  try {
    return { issues: await reviewReport(text) };
  } catch (e) {
    console.error("proofread", e);
    return { error: "Couldn't run the AI check right now. Try again in a minute." };
  }
}

/** AI draft of the report overview. Returned to the editor; nothing is saved until the inspector saves it. */
export async function draftReportSummary(reportId: string): Promise<{ error?: string; text?: string }> {
  const { supabase } = await getContext();
  if (!aiConfigured()) return { error: "AI isn't set up yet (needs an Anthropic API key on the server)." };
  const [sections, items, comments] = await Promise.all([
    supabase.from("report_sections").select("id, name").eq("report_id", reportId).order("sort_order"),
    supabase.from("report_items").select("id, section_id, name, rating, info_values, notes").eq("report_id", reportId).order("sort_order"),
    supabase.from("item_comments").select("report_item_id, title, body, severity, location").eq("report_id", reportId).order("sort_order"),
  ]);
  if (!sections.data?.length) return { error: "Report not found" };
  if (!comments.data?.length) return { text: "No significant issues were noted during the inspection." };
  try {
    return { text: await draftSummary(reportAsText(sections.data, items.data ?? [], comments.data ?? [])) };
  } catch (e) {
    console.error("summary", e);
    return { error: "Couldn't draft the summary right now. Try again in a minute." };
  }
}

export async function saveReportSummary(reportId: string, text: string): Promise<{ error?: string }> {
  const { supabase } = await getContext();
  const { error } = await supabase.from("reports").update({ summary_note: text.trim().slice(0, 8000) || null }).eq("id", reportId);
  return error ? { error: error.message } : {};
}

/**
 * Reads the data plate in an uploaded photo and returns a comment for the item: equipment, model,
 * serial, age, and any CPSC recall that lists the model. The editor adds it like any other comment.
 */
export async function readPlateFromPhoto(mediaId: string): Promise<PlateResult> {
  const { supabase } = await getContext();
  if (!aiConfigured()) return { error: "AI isn't set up yet (needs an Anthropic API key on the server)." };
  const { data: m } = await supabase.from("media").select("id, kind, storage_path").eq("id", mediaId).maybeSingle();
  if (!m?.storage_path || m.kind !== "photo") return { error: "Photo not found." };
  const { data: blob, error } = await supabase.storage.from("inspection-media").download(m.storage_path);
  if (error || !blob) return { error: "Couldn't load the photo." };
  return plateComment(Buffer.from(await blob.arrayBuffer()).toString("base64"), (blob.type || "image/jpeg").split(";")[0]!);
}

/** Suggests a caption for a photo from the image and the item's comments. Nothing is saved. */
export async function suggestCaption(mediaId: string): Promise<{ error?: string; caption?: string }> {
  const { supabase } = await getContext();
  if (!aiConfigured()) return { error: "AI isn't set up yet (needs an Anthropic API key on the server)." };
  const { data: m } = await supabase.from("media").select("kind, storage_path, report_item_id, report_items(name, notes, item_comments!item_comments_report_item_id_fkey(title, body))").eq("id", mediaId).maybeSingle();
  if (!m?.storage_path || m.kind !== "photo") return { error: "Photo not found." };
  const { data: blob } = await supabase.storage.from("inspection-media").download(m.storage_path);
  if (!blob || blob.size > 5_000_000) return { error: "Couldn't load the photo." };
  const type = (blob.type || "image/jpeg").split(";")[0] as "image/jpeg";
  if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(type)) return { error: "Use a JPEG or PNG photo." };
  const it = m.report_items;
  const context = it ? [`Item: ${it.name}`, it.notes && `Notes: ${it.notes}`, ...it.item_comments.map((c) => `Comment: ${c.title}. ${c.body}`)].filter(Boolean).join("\n") : "";
  try {
    return { caption: await captionPhoto({ data: Buffer.from(await blob.arrayBuffer()).toString("base64"), mediaType: type }, context) };
  } catch (e) {
    console.error("caption", e);
    return { error: "Couldn't suggest a caption right now." };
  }
}

export async function savePhotoMarkup(mediaId: string, caption: string, annotations: unknown): Promise<{ error?: string }> {
  const { supabase } = await getContext();
  const a = parseAnnotations(annotations);
  const { error } = await supabase.from("media").update({ caption: caption.trim().slice(0, 200) || null, annotations: a?.shapes.length ? a : null }).eq("id", mediaId);
  return error ? { error: error.message } : {};
}

/** Returns the comment rewritten per the instruction; the editor shows it and saves it like any edit. */
export async function reviseCommentText(commentId: string, instruction: string): Promise<{ error?: string; revised?: RevisedComment }> {
  const { supabase } = await getContext();
  if (!aiConfigured()) return { error: "AI isn't set up yet (needs an Anthropic API key on the server)." };
  const text = instruction.trim().slice(0, 1000);
  if (!text) return { error: "Say or type what to change." };
  const { data: c } = await supabase.from("item_comments").select("title, body, severity, location, report_items!item_comments_report_item_id_fkey(name)").eq("id", commentId).maybeSingle();
  if (!c) return { error: "Comment not found." };
  try {
    return { revised: await reviseComment({ title: c.title, body: c.body, severity: c.severity, location: c.location }, text, c.report_items?.name ?? "") };
  } catch (e) {
    console.error("revise", e);
    return { error: "Couldn't make that change right now." };
  }
}
