"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { seedCompanyDefaults } from "@/lib/defaults";

export async function createCompany(_: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const supabase = await createClient();
  const name = String(form.get("name") ?? "").trim();
  const displayName = String(form.get("display_name") ?? "").trim();
  const slug = String(form.get("slug") ?? "").trim().toLowerCase();
  if (!name || !displayName || !slug) return { error: "Please fill in every field." };
  if (!/^[a-z0-9][a-z0-9-]{1,62}$/.test(slug)) return { error: "The booking link can use lowercase letters, numbers and dashes." };

  const { data: companyId, error } = await supabase.rpc("create_company", { p_name: name, p_slug: slug, p_display_name: displayName });
  if (error) return { error: error.code === "23505" ? "That booking link is taken. Try another." : error.message };
  await seedCompanyDefaults(supabase, companyId);
  redirect("/dashboard");
}
