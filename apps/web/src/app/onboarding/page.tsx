import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { OnboardingForm } from "./onboarding-form";

export const metadata = { title: "Set up your company" };

export default async function OnboardingPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  const { count } = await supabase.from("company_members").select("id", { count: "exact", head: true }).eq("user_id", data.user.id);
  if (count) redirect("/dashboard");
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="mb-1 text-xl font-semibold">Set up your company</h1>
        <p className="mb-6 text-sm text-slate-500">We&apos;ll add starter services, pricing rules, an agreement and a Maryland template you can edit.</p>
        <OnboardingForm />
      </div>
    </main>
  );
}
