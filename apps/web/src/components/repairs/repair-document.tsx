import { REPAIR_ACTIONS, repairTotals } from "@his/shared";
import type { RepairData } from "@/lib/repairs";
import { formatAddress, formatDateTime, fullName } from "@/lib/format";

const money = (c: number) => `$${Math.round(c / 100).toLocaleString("en-US")}`;

/** The printable repair request (also the PDF). */
export function RepairDocument({ data }: { data: RepairData }) {
  const { inspection: i, comments, lines, request } = data;
  const c = i.companies!;
  const byId = new Map(comments.map((x) => [x.id, x]));
  const rows = lines.map((l) => ({ l, c: byId.get(l.comment_id) })).filter((r): r is { l: typeof r.l; c: NonNullable<typeof r.c> } => !!r.c);
  const totals = repairTotals(rows.map((r) => r.l), Object.fromEntries(comments.map((x) => [x.id, { low: x.cost_low_cents, high: x.cost_high_cents }])));
  const client = i.inspection_contacts.find((x) => x.role === "client")?.contacts;
  const agent = i.inspection_contacts.find((x) => x.role === "buyer_agent")?.contacts;
  return (
    <article className="mx-auto max-w-3xl bg-white p-8 text-slate-900">
      <header className="border-b border-slate-200 pb-4">
        <p className="text-sm uppercase tracking-wide text-slate-500">Repair request</p>
        <h1 className="text-2xl font-semibold">{formatAddress(i.properties)}</h1>
        <p className="mt-1 text-sm text-slate-600">
          Based on the home inspection by {c.name}{c.license_number ? ` (Lic. ${c.license_number})` : ""} on {formatDateTime(i.scheduled_start, c.timezone)}, report #{i.number}.
        </p>
        <p className="mt-1 text-sm text-slate-600">Buyer: {fullName(client)}{agent ? ` · Buyer's agent: ${fullName(agent)}${agent.agencies?.name ? `, ${agent.agencies.name}` : ""}` : ""}</p>
      </header>
      {rows.length === 0 ? <p className="mt-6 text-sm text-slate-600">No items selected.</p> : (
        <table className="mt-6 w-full text-left text-sm">
          <thead className="border-b border-slate-300 text-xs uppercase text-slate-500">
            <tr><th className="py-2 pr-2">#</th><th className="py-2 pr-2">Item</th><th className="py-2 pr-2">Request</th><th className="py-2 text-right">Amount</th></tr>
          </thead>
          <tbody>
            {rows.map(({ l, c: x }, n) => (
              <tr key={l.comment_id} className="border-b border-slate-100 align-top [break-inside:avoid]">
                <td className="py-2 pr-2 text-slate-500">{n + 1}</td>
                <td className="py-2 pr-2">
                  <p className="font-medium">{x.section} › {x.item}: {x.title}{x.location ? ` (${x.location})` : ""}</p>
                  <p className="text-slate-600">{x.body}</p>
                  {l.note && <p className="mt-1 italic text-slate-700">Note: {l.note}</p>}
                </td>
                <td className="py-2 pr-2">{REPAIR_ACTIONS[l.action]}</td>
                <td className="py-2 text-right tabular-nums">
                  {l.action === "credit" ? (l.credit_cents != null ? money(l.credit_cents) : "—")
                    : x.cost_low_cents != null && x.cost_high_cents != null ? <span className="text-slate-500">est. {money(x.cost_low_cents)}–{money(x.cost_high_cents)}</span> : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="mt-4 space-y-1 text-right text-sm">
        {totals.credit > 0 && <p><span className="text-slate-500">Total credit requested:</span> <strong>{money(totals.credit)}</strong></p>}
        {totals.high > 0 && <p className="text-slate-500">Estimated cost of requested repairs: {money(totals.low)}–{money(totals.high)}</p>}
      </div>
      {request?.notes && <section className="mt-6"><h2 className="font-semibold">Additional terms</h2><p className="mt-1 whitespace-pre-wrap text-sm">{request.notes}</p></section>}
      <footer className="mt-8 border-t border-slate-200 pt-3 text-xs text-slate-500">
        Cost figures are typical ranges for planning only, not quotes. Get estimates from licensed contractors. Prepared from the inspection report; see the full report for details and photos.
      </footer>
    </article>
  );
}
