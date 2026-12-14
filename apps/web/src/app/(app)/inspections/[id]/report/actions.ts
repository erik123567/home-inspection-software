"use server";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { getContext } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { enqueueForTrigger, sendDue } from "@/lib/messaging";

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
