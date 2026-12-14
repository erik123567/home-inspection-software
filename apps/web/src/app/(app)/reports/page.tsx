import Link from "next/link";
import { Card, Input, LinkButton, PageHeader, table, Button } from "@/components/ui";
import { formatCents, formatDateTime } from "@/lib/format";
import { loadBusinessReport, resolveRange } from "@/lib/business-report";
import { getContext } from "@/lib/session";
import type { PayRow, Row } from "@his/shared";

export const metadata = { title: "Reports" };
const RANGES = [["this_month", "This month"], ["last_month", "Last month"], ["ytd", "Year to date"], ["last_year", "Last year"]] as const;
const money = (c: number) => formatCents(c).replace(/\.00$/, "");

function Table({ title, rows, label, empty, pay }: { title: string; rows: (Row | PayRow)[]; label: string; empty: string; pay?: boolean }) {
  return (
    <Card title={title}>
      {rows.length === 0 ? <p className="text-sm text-slate-500">{empty}</p> : (
        <div className={table.wrap}>
          <table className={table.table}>
            <thead><tr>
              <th className={table.th}>{label}</th><th className={`${table.th} text-right`}>Inspections</th><th className={`${table.th} text-right`}>Revenue</th>
              {pay && <><th className={`${table.th} text-right`}>Pay</th><th className={table.th}>Basis</th></>}
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {rows.slice(0, 25).map((r) => (
                <tr key={r.key}>
                  <td className={table.td}>{r.label}{r.extra ? <span className="text-slate-500"> · {r.extra}</span> : null}</td>
                  <td className={`${table.td} text-right tabular-nums`}>{r.count}</td>
                  <td className={`${table.td} text-right tabular-nums`}>{money(r.revenueCents)}</td>
                  {pay && "payCents" in r && <><td className={`${table.td} text-right tabular-nums`}>{r.payCents == null ? "—" : money(r.payCents)}</td><td className={`${table.td} text-slate-500`}>{r.basis}</td></>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const sp = await searchParams;
  const { company } = await getContext();
  const range = resolveRange(sp, company.timezone);
  const { summary: s, cancelled, collectedCents, owed } = await loadBusinessReport(range);
  const qs = `from=${range.from}&to=${range.to}`;
  const tiles = [
    ["Inspections", String(s.count), cancelled ? `${cancelled} cancelled` : ""],
    ["Booked revenue", money(s.revenueCents), `${money(s.averageCents)} average`],
    ["Collected in period", money(collectedCents), "payments received"],
    ["Unpaid on these jobs", money(s.unpaidCents), ""],
  ];
  return (
    <>
      <PageHeader title="Reports" subtitle={`${range.label} · ${range.from} to ${range.to}`} actions={<LinkButton variant="secondary" href={`/reports/export.csv?${qs}`} prefetch={false}>Export CSV</LinkButton>} />
      <div className="mb-6 flex flex-wrap items-end gap-2 text-sm">
        {RANGES.map(([k, label]) => (
          <Link key={k} href={`/reports?range=${k}`} className={`rounded-full px-3 py-1 ${range.label === label ? "bg-slate-900 text-white" : "bg-white ring-1 ring-slate-200"}`}>{label}</Link>
        ))}
        <form className="ml-auto flex items-end gap-2">
          <Input type="date" name="from" defaultValue={range.from} aria-label="From" className="w-40" />
          <Input type="date" name="to" defaultValue={range.to} aria-label="To" className="w-40" />
          <Button variant="secondary">Go</Button>
        </form>
      </div>
      <div className="mb-6 grid gap-3 sm:grid-cols-4">
        {tiles.map(([label, value, note]) => (
          <div key={label} className="rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
            {note && <p className="text-xs text-slate-500">{note}</p>}
          </div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Table title="Top referring agents" rows={s.agents} label="Agent" empty="No agent referrals in this period." />
        <Table title="By agency" rows={s.agencies} label="Agency" empty="No agencies in this period." />
        <Table title="By service" rows={s.services} label="Service" empty="No services in this period." />
        <Table title="By how they booked" rows={s.sources.map((r) => ({ ...r, label: { online: "Online booking", office: "Office", agent: "Agent", phone: "Phone", import: "Imported" }[r.label] ?? r.label }))} label="Source" empty="Nothing booked in this period." />
        <div className="lg:col-span-2"><Table title="Inspector pay" rows={s.inspectors} label="Inspector" pay empty="No assigned inspections in this period. Set pay rates in Settings → Team." /></div>
        <Card title={`Unpaid finished inspections (${owed.length})`} className="lg:col-span-2">
          {owed.length === 0 ? <p className="text-sm text-slate-500">Nothing outstanding.</p> : (
            <ul className="divide-y divide-slate-100 text-sm">
              {owed.map((o) => (
                <li key={o.id} className="flex justify-between gap-2 py-2">
                  <Link href={`/inspections/${o.id}`} className="hover:underline">#{o.number} · {o.street} · {formatDateTime(o.date, company.timezone)}</Link>
                  <span className="tabular-nums font-medium">{money(o.dueCents)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      {s.count > 0 && <p className="mt-4 text-xs text-slate-500">{s.noAgent} of {s.count} inspections had no buyer&apos;s agent. When two agents share a job, its fee is split between them.</p>}
    </>
  );
}
