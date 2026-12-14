"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getContext } from "@/lib/session";
import { str } from "@/lib/format";
import type { Enums } from "@his/db";

const TYPES = ["client", "agent", "attorney", "lender", "other"] as const;

function fields(form: FormData) {
  const t = String(form.get("type") ?? "client");
  return {
    type: ((TYPES as readonly string[]).includes(t) ? t : "client") as Enums<"contact_type">,
    first_name: String(form.get("first_name") ?? "").trim(),
    last_name: String(form.get("last_name") ?? "").trim(),
    email: str(form.get("email"))?.toLowerCase() ?? null,
    phone: str(form.get("phone")),
    agency_id: str(form.get("agency_id")),
    license_number: str(form.get("license_number")),
    referral_source: str(form.get("referral_source")),
    notes: str(form.get("notes")),
    tags: String(form.get("tags") ?? "").split(",").map((s) => s.trim()).filter(Boolean),
  };
}

export async function saveContact(_: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const { supabase, company } = await getContext();
  const id = str(form.get("id"));
  const f = fields(form);
  if (!f.first_name && !f.last_name) return { error: "Enter a name." };
  if (id) {
    const { error } = await supabase.from("contacts").update(f).eq("id", id);
    if (error) return { error: error.message };
    revalidatePath(`/contacts/${id}`);
    return {};
  }
  const { data, error } = await supabase.from("contacts").insert({ ...f, company_id: company.id }).select("id").single();
  if (error) return { error: error.message };
  redirect(`/contacts/${data.id}`);
}

export async function saveAgency(_: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const { supabase, company } = await getContext();
  const id = str(form.get("id"));
  const f = { name: String(form.get("name") ?? "").trim(), phone: str(form.get("phone")), email: str(form.get("email")),
    address: str(form.get("address")), website: str(form.get("website")), notes: str(form.get("notes")) };
  if (!f.name) return { error: "Enter the agency name." };
  if (id) {
    const { error } = await supabase.from("agencies").update(f).eq("id", id);
    if (error) return { error: error.message };
    revalidatePath(`/agencies/${id}`);
    return {};
  }
  const { data, error } = await supabase.from("agencies").insert({ ...f, company_id: company.id }).select("id").single();
  if (error) return { error: error.message };
  redirect(`/agencies/${data.id}`);
}
