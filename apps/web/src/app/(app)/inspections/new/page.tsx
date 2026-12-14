import { requireOffice } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import { NewInspectionForm } from "./new-inspection-form";
import { fullName } from "@/lib/format";

export const metadata = { title: "New inspection" };

export default async function NewInspectionPage({ searchParams }: PageProps<"/inspections/new">) {
  const sp = await searchParams;
  const { supabase, company } = await requireOffice();
  const [services, clients, agents, members] = await Promise.all([
    supabase.from("services").select("id, name, kind, base_price_cents").eq("is_active", true).order("kind").order("sort_order"),
    supabase.from("contacts").select("id, first_name, last_name, email").eq("type", "client").order("updated_at", { ascending: false }).limit(500),
    supabase.from("contacts").select("id, first_name, last_name, agencies(name)").eq("type", "agent").order("last_name").limit(1000),
    supabase.from("company_members").select("id, display_name, role").eq("is_active", true).order("display_name"),
  ]);
  return (
    <>
      <PageHeader title="New inspection" subtitle="Booking creates the inspection, invoice and agreement in one step." />
      <NewInspectionForm
        defaultState={company.state_code ?? "MD"}
        defaultDate={typeof sp.date === "string" ? sp.date : ""}
        defaultTime={typeof sp.time === "string" ? sp.time : "09:00"}
        services={services.data ?? []}
        clients={(clients.data ?? []).map((c) => ({ id: c.id, label: `${fullName(c)}${c.email ? ` (${c.email})` : ""}` }))}
        agents={(agents.data ?? []).map((a) => ({ id: a.id, label: `${fullName(a)}${a.agencies?.name ? `, ${a.agencies.name}` : ""}` }))}
        members={(members.data ?? []).filter((m) => m.role !== "office").map((m) => ({ id: m.id, label: m.display_name }))}
        preselectAgent={typeof sp.agent === "string" ? sp.agent : undefined}
        preselectClient={typeof sp.client === "string" ? sp.client : undefined}
      />
    </>
  );
}
