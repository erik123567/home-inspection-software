import { loadBusinessReport, resolveRange } from "@/lib/business-report";
import { formatAddress, fullName } from "@/lib/format";
import { getContext } from "@/lib/session";

const cell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  // Quote, and neutralise spreadsheet formulas.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) || safe !== s ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export async function GET(req: Request) {
  const { company } = await getContext();
  const range = resolveRange(Object.fromEntries(new URL(req.url).searchParams), company.timezone);
  const { jobs } = await loadBusinessReport(range);
  const head = ["Number", "Date", "Status", "Address", "Services", "Total", "Paid", "Client", "Buyer's agent", "Agency", "Inspector", "Source"];
  const lines = jobs.map((j) => {
    const client = j.inspection_contacts.find((c) => c.role === "client")?.contacts;
    const agents = j.inspection_contacts.filter((c) => c.role === "buyer_agent").map((c) => c.contacts);
    return [
      j.number, j.scheduled_start ? new Date(j.scheduled_start).toLocaleString("en-US", { timeZone: company.timezone }) : "", j.status,
      formatAddress(j.properties), j.inspection_services.map((s) => s.name).join("; "),
      ((j.total_cents ?? 0) / 100).toFixed(2), (j.invoices.reduce((s, i) => s + i.amount_paid_cents - i.refunded_cents, 0) / 100).toFixed(2),
      fullName(client), agents.map((a) => fullName(a)).join("; "), agents.map((a) => a?.agencies?.name ?? "").filter(Boolean).join("; "),
      j.inspection_inspectors.map((i) => i.company_members?.display_name).join("; "), j.source,
    ].map(cell).join(",");
  });
  return new Response([head.join(","), ...lines].join("\r\n") + "\r\n", {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="inspections-${range.from}-to-${range.to}.csv"` },
  });
}
