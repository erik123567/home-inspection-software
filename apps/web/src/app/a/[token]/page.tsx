import Link from "next/link";
import { notFound } from "next/navigation";
import { agentFromToken } from "@/lib/agent-portal";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatAddress, formatDateTime, fullName, STATUS_LABEL } from "@/lib/format";

export const metadata = { title: "Agent portal", robots: { index: false } };

// Private link per agent: every inspection they're on with this company, and (for their buyers) the report.
export default async function AgentPortal({ params }: PageProps<"/a/[token]">) {
  const { token } = await params;
  const agent = await agentFromToken(token);
  if (!agent) notFound();
  const c = agent.companies!;
  const db = createAdminClient();
  const { data: links } = await db.from("inspection_contacts")
    .select(`role, inspections!inner(id, scheduled_start, status, company_id,
      properties(street, unit, city, state_code, postal_code),
      inspection_contacts(role, contacts(first_name, last_name)))`)
    .eq("contact_id", agent.id).in("role", ["buyer_agent", "listing_agent"]);
  const rows = (links ?? [])
    .filter((l) => l.inspections.company_id === agent.company_id && l.inspections.status !== "cancelled")
    .sort((a, b) => (b.inspections.scheduled_start ?? "").localeCompare(a.inspections.scheduled_start ?? ""));
  const ids = rows.map((r) => r.inspections.id);
  const released = new Set<string>();
  for (const id of ids) {
    const { data } = await db.rpc("inspection_release_status", { iid: id }).maybeSingle();
    if (data?.releasable) released.add(id);
  }
  const now = new Date().toISOString();
  const upcoming = rows.filter((r) => (r.inspections.scheduled_start ?? "") >= now).reverse();
  const past = rows.filter((r) => (r.inspections.scheduled_start ?? "") < now);

  const card = (r: (typeof rows)[number]) => {
    const i = r.inspections;
    const buyer = r.role === "buyer_agent";
    const client = i.inspection_contacts.find((x) => x.role === "client")?.contacts;
    const canReport = buyer && c.agent_report_access && released.has(i.id);
    return (
      <li key={i.id} className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-medium">{formatAddress(i.properties)}</p>
          <span className="text-xs text-slate-500">{STATUS_LABEL[i.status] ?? i.status}</span>
        </div>
        <p className="text-sm text-slate-600">{formatDateTime(i.scheduled_start, c.timezone)}{buyer && client ? ` · Buyer: ${fullName(client)}` : ""} · You: {buyer ? "buyer's agent" : "listing agent"}</p>
        {canReport ? (
          <div className="mt-3 flex flex-wrap gap-2 text-sm">
            <Link className="rounded-md bg-slate-900 px-3 py-1.5 font-medium text-white" href={`/a/${token}/${i.id}/report`}>View report</Link>
            <a className="rounded-md border border-slate-300 px-3 py-1.5 font-medium" href={`/a/${token}/${i.id}/report.pdf`}>PDF</a>
            <Link className="rounded-md border border-slate-300 px-3 py-1.5 font-medium" href={`/a/${token}/${i.id}/repairs`}>Repair request</Link>
          </div>
        ) : buyer && i.status !== "published" && (i.scheduled_start ?? "") < now ? (
          <p className="mt-2 text-xs text-slate-500">The report shows up here once it&apos;s released to your buyer.</p>
        ) : null}
      </li>
    );
  };

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-4 sm:p-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">{c.name}</p>
          <h1 className="text-2xl font-semibold">Hi {agent.first_name || fullName(agent)}</h1>
          <p className="text-sm text-slate-600">Your inspections with {c.name}. Keep this link private; it&apos;s yours.</p>
        </div>
        {c.booking_enabled && <Link href={`/book/${c.slug}?agent=${token}`} className="rounded-md bg-slate-900 px-3.5 py-2 text-sm font-medium text-white">Book an inspection for a client</Link>}
      </header>
      <section>
        <h2 className="mb-2 font-semibold">Upcoming ({upcoming.length})</h2>
        {upcoming.length ? <ul className="space-y-2">{upcoming.map(card)}</ul> : <p className="text-sm text-slate-600">Nothing scheduled.</p>}
      </section>
      <section>
        <h2 className="mb-2 font-semibold">Past</h2>
        {past.length ? <ul className="space-y-2">{past.map(card)}</ul> : <p className="text-sm text-slate-600">No past inspections yet.</p>}
      </section>
      <footer className="text-center text-xs text-slate-400">{c.name}{c.phone ? ` · ${c.phone}` : ""}{c.email ? ` · ${c.email}` : ""}</footer>
    </main>
  );
}
