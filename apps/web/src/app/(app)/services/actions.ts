"use server";
import { revalidatePath } from "next/cache";
import { requireOffice } from "@/lib/session";
import { centsFromDollars, int, str } from "@/lib/format";

export async function saveService(form: FormData) {
  const { supabase, company } = await requireOffice();
  const id = str(form.get("id"));
  const row = {
    name: String(form.get("name") ?? "").trim() || "Untitled service",
    kind: form.get("kind") === "add_on" ? ("add_on" as const) : ("service" as const),
    description: str(form.get("description")),
    base_price_cents: centsFromDollars(form.get("price")),
    duration_minutes: int(form.get("duration_minutes")) ?? 0,
    show_online: form.get("show_online") === "on",
    is_active: form.get("is_active") !== "off",
    template_id: str(form.get("template_id")),
  };
  if (id) await supabase.from("services").update(row).eq("id", id);
  else await supabase.from("services").insert({ ...row, company_id: company.id, sort_order: 100 });
  revalidatePath("/services");
}

export async function archiveService(form: FormData) {
  const { supabase } = await requireOffice();
  await supabase.from("services").update({ is_active: false }).eq("id", String(form.get("id")));
  revalidatePath("/services");
}

export async function saveRule(form: FormData) {
  const { supabase, company } = await requireOffice();
  const field = String(form.get("field"));
  const operator = String(form.get("operator"));
  const num = (k: string) => { const v = str(form.get(k)); return v === null ? null : Number(v.replace(/,/g, "")); };
  await supabase.from("pricing_rules").insert({
    company_id: company.id,
    service_id: str(form.get("service_id")),
    name: String(form.get("name") ?? "").trim() || "Pricing rule",
    field, operator,
    value_num: field === "foundation" ? null : num("value"),
    value_num2: operator === "between" ? num("value2") : null,
    value_text: field === "foundation" ? str(form.get("value_text")) : null,
    adjust_type: form.get("adjust_type") === "per_unit" ? "per_unit" : "flat",
    adjust_cents: centsFromDollars(form.get("adjust")),
    unit_size: num("unit_size"),
    adjust_minutes: int(form.get("adjust_minutes")) ?? 0,
  });
  revalidatePath("/services");
}

export async function deleteRule(form: FormData) {
  const { supabase } = await requireOffice();
  await supabase.from("pricing_rules").delete().eq("id", String(form.get("id")));
  revalidatePath("/services");
}

export async function savePromo(form: FormData) {
  const { supabase, company } = await requireOffice();
  const code = String(form.get("code") ?? "").trim().toUpperCase().replace(/\s+/g, "");
  const kind = form.get("kind") === "amount" ? "amount" : "percent";
  const raw = Number(form.get("value"));
  const value = kind === "amount" ? Math.round(raw * 100) : Math.round(raw);
  if (!/^[A-Z0-9_-]{2,30}$/.test(code) || !(value > 0) || (kind === "percent" && value > 100)) return;
  await supabase.from("promo_codes").insert({
    company_id: company.id, code, kind, value,
    expires_on: str(form.get("expires_on")), max_uses: int(form.get("max_uses")),
  });
  revalidatePath("/services");
}

export async function togglePromo(form: FormData) {
  const { supabase } = await requireOffice();
  await supabase.from("promo_codes").update({ is_active: form.get("active") === "1" }).eq("id", String(form.get("id")));
  revalidatePath("/services");
}
