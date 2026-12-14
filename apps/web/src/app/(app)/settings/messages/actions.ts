"use server";
import { revalidatePath } from "next/cache";
import { requireOffice } from "@/lib/session";
import { int, str } from "@/lib/format";

export async function saveAutomation(form: FormData) {
  const { supabase } = await requireOffice();
  const id = String(form.get("id"));
  const templateId = String(form.get("template_id"));
  await supabase.from("automations").update({
    is_active: form.get("is_active") === "on",
    offset_minutes: (int(form.get("offset_hours")) ?? 0) * 60,
    recipients: form.getAll("recipients").map(String),
  }).eq("id", id);
  await supabase.from("message_templates").update({
    subject: str(form.get("subject")),
    body: String(form.get("body") ?? ""),
    channel: form.get("channel") === "sms" ? "sms" : "email",
  }).eq("id", templateId);
  revalidatePath("/settings/messages");
}

export async function addAutomation(form: FormData) {
  const { supabase, company } = await requireOffice();
  const trigger = String(form.get("trigger")) as "booked";
  const channel = form.get("channel") === "sms" ? "sms" : "email";
  const { data: t } = await supabase.from("message_templates").insert({
    company_id: company.id, name: String(form.get("name") ?? "Message"), channel,
    subject: channel === "email" ? "{{company_name}}: {{property_address}}" : null,
    body: "Hi {{recipient_first_name}},\n\n\n{{company_name}}",
  }).select("id").single();
  if (!t) return;
  await supabase.from("automations").insert({
    company_id: company.id, name: String(form.get("name") ?? "Message"), trigger, message_template_id: t.id,
    offset_minutes: (int(form.get("offset_hours")) ?? 0) * 60, recipients: ["client"], is_active: false,
  });
  revalidatePath("/settings/messages");
}
