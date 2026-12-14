"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireOffice } from "@/lib/session";
import { centsFromDollars, str } from "@/lib/format";
import type { Enums } from "@his/db";

const SEVERITIES = ["info", "maintenance", "recommendation", "deficiency", "safety"];
const back = (id: string) => revalidatePath(`/templates/${id}`);

/** "Material: Asphalt, Metal" per line → [{label, options}] */
function parseInfo(text: string) {
  return text.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const [label, opts] = l.split(":");
    return { label: label!.trim(), options: (opts ?? "").split(",").map((o) => o.trim()).filter(Boolean) };
  });
}

export async function createTemplate(form: FormData) {
  const { supabase, company } = await requireOffice();
  const { data } = await supabase.from("templates").insert({ company_id: company.id, name: String(form.get("name") || "New template") }).select("id").single();
  if (data) redirect(`/templates/${data.id}`);
}

export async function saveTemplate(form: FormData) {
  const { supabase } = await requireOffice();
  const id = String(form.get("id"));
  await supabase.from("templates").update({ name: String(form.get("name") ?? "").trim() || "Template", description: str(form.get("description")), standard: str(form.get("standard")) }).eq("id", id);
  back(id);
}

export async function addSection(form: FormData) {
  const { supabase, company } = await requireOffice();
  const tid = String(form.get("template_id"));
  await supabase.from("template_sections").insert({ company_id: company.id, template_id: tid, name: String(form.get("name") || "New section"), sort_order: Number(form.get("sort_order") ?? 999) });
  back(tid);
}

export async function saveSection(form: FormData) {
  const { supabase } = await requireOffice();
  const tid = String(form.get("template_id"));
  const id = String(form.get("id"));
  if (form.get("_delete")) await supabase.from("template_sections").delete().eq("id", id);
  else await supabase.from("template_sections").update({ name: String(form.get("name") ?? ""), description: str(form.get("description")) }).eq("id", id);
  back(tid);
}

export async function moveSection(form: FormData) {
  const { supabase } = await requireOffice();
  const tid = String(form.get("template_id"));
  const dir = Number(form.get("dir"));
  const { data: secs } = await supabase.from("template_sections").select("id").eq("template_id", tid).order("sort_order");
  const list = (secs ?? []).map((s) => s.id);
  const i = list.indexOf(String(form.get("id")));
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j]!, list[i]!];
  await Promise.all(list.map((id, k) => supabase.from("template_sections").update({ sort_order: k }).eq("id", id)));
  back(tid);
}

export async function addItem(form: FormData) {
  const { supabase, company } = await requireOffice();
  const tid = String(form.get("template_id"));
  await supabase.from("template_items").insert({ company_id: company.id, section_id: String(form.get("section_id")), name: String(form.get("name") || "New item"), sort_order: 999 });
  back(tid);
}

export async function saveItem(form: FormData) {
  const { supabase } = await requireOffice();
  const tid = String(form.get("template_id"));
  const id = String(form.get("id"));
  if (form.get("_delete")) await supabase.from("template_items").delete().eq("id", id);
  else await supabase.from("template_items").update({ name: String(form.get("name") ?? ""), info_fields: parseInfo(String(form.get("info") ?? "")) }).eq("id", id);
  back(tid);
}

export async function saveComment(form: FormData) {
  const { supabase, company } = await requireOffice();
  const tid = String(form.get("template_id"));
  const id = str(form.get("id"));
  if (id && form.get("_delete")) { await supabase.from("comments_library").delete().eq("id", id); back(tid); return; }
  const sev = String(form.get("severity"));
  const row = {
    title: String(form.get("title") ?? "").trim() || "Comment",
    body: String(form.get("body") ?? ""),
    severity: (SEVERITIES.includes(sev) ? sev : "info") as Enums<"comment_severity">,
    is_default: form.get("is_default") === "on",
    cost_low_cents: str(form.get("cost_low")) ? centsFromDollars(form.get("cost_low")) : null,
    cost_high_cents: str(form.get("cost_high")) ? centsFromDollars(form.get("cost_high")) : null,
  };
  if (id) await supabase.from("comments_library").update(row).eq("id", id);
  else await supabase.from("comments_library").insert({ ...row, company_id: company.id, template_item_id: String(form.get("template_item_id")) });
  back(tid);
}
