"use server";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { getContext } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { enqueueForTrigger, sendDue } from "@/lib/messaging";
import { aiConfigured } from "@/lib/ai/match";
import { processVoiceNotes } from "@/lib/ai/voice-notes";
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
