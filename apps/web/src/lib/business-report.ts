import "server-only";
import { summarizeBusiness, zonedToUtc, localDate, type BizJob } from "@his/shared";
import { requireOffice } from "@/lib/session";
import { fullName } from "@/lib/format";

export type Range = { from: string; to: string; label: string };

/** Resolves ?range=this_month|last_month|ytd|last_year or ?from=&to= (inclusive dates, company time). */
export function resolveRange(sp: Record<string, string | string[] | undefined>, tz: string): Range {
  const today = localDate(new Date(), tz);
  const [y, m] = today.split("-").map(Number) as [number, number];
  const pad = (n: number) => String(n).padStart(2, "0");
  const lastDay = (yy: number, mm: number) => new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  const from = typeof sp.from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.from) ? sp.from : null;
  const to = typeof sp.to === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.to) ? sp.to : null;
  if (from && to && from <= to) return { from, to, label: `${from} to ${to}` };
  switch (sp.range) {
    case "last_month": { const yy = m === 1 ? y - 1 : y, mm = m === 1 ? 12 : m - 1; return { from: `${yy}-${pad(mm)}-01`, to: `${yy}-${pad(mm)}-${lastDay(yy, mm)}`, label: "Last month" }; }
    case "ytd": return { from: `${y}-01-01`, to: today, label: "Year to date" };
    case "last_year": return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31`, label: `${y - 1}` };
    default: return { from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${lastDay(y, m)}`, label: "This month" };
  }
}

function nextDay(d: string) {
  const [y, m, dd] = d.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, dd + 1)).toISOString().slice(0, 10);
}

export async function loadBusinessReport(range: Range) {
  const { supabase, company } = await requireOffice();
  const start = zonedToUtc(range.from, "00:00", company.timezone).toISOString();
  const end = zonedToUtc(nextDay(range.to), "00:00", company.timezone).toISOString();
  const [{ data: rows }, { count: cancelled }, { data: payments }, { data: openInvoices }] = await Promise.all([
    supabase.from("inspections").select(`id, number, status, source, scheduled_start, total_cents,
        properties(street, unit, city, state_code, postal_code),
        inspection_services(name, price_cents),
        inspection_contacts(role, contacts(id, first_name, last_name, agencies(name))),
        inspection_inspectors(member_id, company_members(display_name, pay_type, pay_value)),
        invoices(total_cents, amount_paid_cents, refunded_cents, status)`)
      .neq("status", "cancelled").gte("scheduled_start", start).lt("scheduled_start", end).order("scheduled_start").limit(5000),
    supabase.from("inspections").select("id", { count: "exact", head: true }).eq("status", "cancelled").gte("scheduled_start", start).lt("scheduled_start", end),
    supabase.from("payments").select("amount_cents, method").gte("received_at", start).lt("received_at", end).limit(10000),
    supabase.from("invoices").select("total_cents, amount_paid_cents, inspections!inner(id, number, status, scheduled_start, properties(street))")
      .eq("status", "open").in("inspections.status", ["completed", "published"]).limit(500),
  ]);
  const jobs = rows ?? [];
  const biz: BizJob[] = jobs.map((j) => ({
    id: j.id, totalCents: j.total_cents ?? 0, source: j.source,
    paidCents: j.invoices.reduce((s, inv) => s + (inv.status === "void" ? 0 : inv.amount_paid_cents - inv.refunded_cents), 0),
    services: j.inspection_services.map((s) => ({ name: s.name, priceCents: s.price_cents })),
    agents: j.inspection_contacts.filter((c) => c.role === "buyer_agent" && c.contacts).map((c) => ({ id: c.contacts!.id, name: fullName(c.contacts), agency: c.contacts!.agencies?.name ?? null })),
    inspectors: j.inspection_inspectors.map((i) => ({ id: i.member_id, name: i.company_members?.display_name ?? "?", payType: i.company_members?.pay_type ?? "none", payValue: Number(i.company_members?.pay_value ?? 0) })),
  }));
  const collected = (payments ?? []).reduce((s, p) => s + p.amount_cents, 0);
  const owed = (openInvoices ?? []).filter((i) => i.amount_paid_cents < i.total_cents)
    .map((i) => ({ id: i.inspections.id, number: i.inspections.number, street: i.inspections.properties?.street ?? "", date: i.inspections.scheduled_start, dueCents: i.total_cents - i.amount_paid_cents }));
  return { company, jobs, summary: summarizeBusiness(biz), cancelled: cancelled ?? 0, collectedCents: collected, owed };
}
