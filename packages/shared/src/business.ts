// Owner reports: volume, revenue, referral sources and inspector pay over a date range.

export type BizJob = {
  id: string;
  totalCents: number;
  paidCents: number;
  source: string;
  services: { name: string; priceCents: number }[];
  agents: { id: string; name: string; agency: string | null }[]; // buyer's agents
  inspectors: { id: string; name: string; payType: string; payValue: number }[];
};

export type Row = { key: string; label: string; count: number; revenueCents: number; extra?: string | null };
export type PayRow = Row & { payCents: number | null; basis: string };

const add = (m: Map<string, Row>, key: string, label: string, cents: number, extra?: string | null) => {
  const r = m.get(key) ?? { key, label, count: 0, revenueCents: 0, extra };
  r.count += 1; r.revenueCents += cents; m.set(key, r);
};
const byRevenue = (a: Row, b: Row) => b.revenueCents - a.revenueCents || b.count - a.count || a.label.localeCompare(b.label);

export function summarizeBusiness(jobs: BizJob[]) {
  const services = new Map<string, Row>(), agents = new Map<string, Row>(), agencies = new Map<string, Row>(), sources = new Map<string, Row>();
  const inspectors = new Map<string, PayRow>();
  let revenue = 0, paid = 0, noAgent = 0;
  for (const j of jobs) {
    revenue += j.totalCents; paid += Math.min(j.paidCents, j.totalCents);
    for (const s of j.services) add(services, s.name.toLowerCase(), s.name, s.priceCents);
    add(sources, j.source, j.source, j.totalCents);
    if (!j.agents.length) noAgent++;
    // A job referred by two agents counts for each, with the fee split between them.
    for (const a of j.agents) {
      add(agents, a.id, a.name, Math.round(j.totalCents / j.agents.length), a.agency);
      if (a.agency) add(agencies, a.agency.toLowerCase(), a.agency, Math.round(j.totalCents / j.agents.length));
    }
    for (const i of j.inspectors) {
      const share = Math.round(j.totalCents / j.inspectors.length);
      const r = inspectors.get(i.id) ?? { key: i.id, label: i.name, count: 0, revenueCents: 0, payCents: 0, basis: "" };
      r.count += 1; r.revenueCents += share;
      if (i.payType === "percent") { r.payCents = (r.payCents ?? 0) + Math.round(share * i.payValue / 100); r.basis = `${i.payValue}% of fee`; }
      else if (i.payType === "flat") { r.payCents = (r.payCents ?? 0) + Math.round(i.payValue * 100); r.basis = `$${i.payValue} per job`; }
      else { r.payCents = null; r.basis = "Not tracked"; }
      inspectors.set(i.id, r);
    }
  }
  return {
    count: jobs.length, revenueCents: revenue, paidCents: paid, unpaidCents: revenue - paid,
    averageCents: jobs.length ? Math.round(revenue / jobs.length) : 0, noAgent,
    services: [...services.values()].sort(byRevenue), agents: [...agents.values()].sort(byRevenue),
    agencies: [...agencies.values()].sort(byRevenue), sources: [...sources.values()].sort(byRevenue),
    inspectors: [...inspectors.values()].sort(byRevenue),
  };
}
