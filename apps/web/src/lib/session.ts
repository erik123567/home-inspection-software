import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import type { Tables } from "@his/db";

export type AppContext = {
  supabase: Awaited<ReturnType<typeof createClient>>;
  userId: string;
  email: string | undefined;
  member: Tables<"company_members">;
  company: Tables<"companies">;
  isOffice: boolean; // owner or office staff
};

/** Signed-in user plus their company. Redirects to /login or /onboarding when missing. */
export const getContext = cache(async (): Promise<AppContext> => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const { data: member } = await supabase
    .from("company_members")
    .select("*, companies(*)")
    .eq("user_id", auth.user.id)
    .eq("is_active", true)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (!member || !member.companies) redirect("/onboarding");

  const { companies: company, ...m } = member;
  return {
    supabase,
    userId: auth.user.id,
    email: auth.user.email,
    member: m,
    company,
    isOffice: m.role === "owner" || m.role === "office",
  };
});

export async function requireOffice() {
  const ctx = await getContext();
  if (!ctx.isOffice) redirect("/dashboard");
  return ctx;
}
