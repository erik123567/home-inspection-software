"use server";
import { revalidatePath } from "next/cache";
import { requireOffice } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailConfigured, sendManual, smsConfigured } from "@/lib/messaging";

export type SendResult = { ok?: boolean; error?: string; note?: string };

/** Sends a one-off email or text from the office. */
export async function sendMessage(_prev: SendResult | undefined, form: FormData): Promise<SendResult> {
  const { supabase, company, userId } = await requireOffice();
  const channel = form.get("channel") === "sms" ? "sms" : "email";
  const to = String(form.get("to") ?? "").trim();
  const body = String(form.get("body") ?? "").trim();
  const subject = String(form.get("subject") ?? "").trim();
  const inspectionId = String(form.get("inspection_id") ?? "") || null;
  const contactId = String(form.get("contact_id") ?? "") || null;
  if (!to) return { error: "Pick who to send it to." };
  if (channel === "email" && !/^\S+@\S+\.\S+$/.test(to)) return { error: "That email address doesn't look right." };
  if (channel === "sms" && to.replace(/\D/g, "").length < 10) return { error: "That phone number doesn't look right." };
  if (!body) return { error: "Write a message." };
  if (channel === "email" && !subject) return { error: "Add a subject." };
  // The job and contact must be this company's (RLS hides anyone else's).
  if (inspectionId) {
    const { data } = await supabase.from("inspections").select("id").eq("id", inspectionId).maybeSingle();
    if (!data) return { error: "Job not found." };
  }
  if (contactId) {
    const { data } = await supabase.from("contacts").select("id, sms_opt_in").eq("id", contactId).maybeSingle();
    if (!data) return { error: "Contact not found." };
    if (channel === "sms" && !data.sms_opt_in) return { error: "This contact has opted out of texts." };
  }
  const res = await sendManual(createAdminClient(), { companyId: company.id, inspectionId, contactId, channel, to, subject, body: body.slice(0, 5000), sentBy: userId });
  revalidatePath("/inbox"); if (inspectionId) revalidatePath(`/inspections/${inspectionId}`); if (contactId) revalidatePath(`/contacts/${contactId}`);
  if (res.status === "failed") return { error: res.error ?? "Sending failed." };
  if (res.status === "skipped") {
    const what = channel === "email" ? (emailConfigured() ? "" : "email") : (smsConfigured() ? "" : "texting");
    return { ok: true, note: `Saved, but ${what || "sending"} isn't set up yet, so it wasn't delivered.` };
  }
  return { ok: true };
}

export async function markRead(ids: string[]) {
  const { supabase } = await requireOffice();
  if (!ids.length) return;
  await supabase.from("messages").update({ read_at: new Date().toISOString() }).in("id", ids.slice(0, 200)).is("read_at", null);
  revalidatePath("/", "layout");
}
