import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatAddress, formatCents, formatDateTime, fullName } from "@/lib/format";
import { brandColor, logoUrl } from "@/lib/branding";

export const metadata = { title: "Invoice", robots: { index: false } };

/** Invoice, or receipt once paid. Anyone with the client's link can see it, like the rest of their page. */
export default async function InvoicePage({ params }: PageProps<"/r/[token]/invoice">) {
  const { token } = await params;
  if (!/^[a-f0-9]{36}$/.test(token)) notFound();
  const { data: i } = await createAdminClient().from("inspections").select(`
    number, scheduled_start,
    companies(name, address, phone, email, website, timezone, logo_path, brand_color, license_number),
    properties(street, unit, city, state_code, postal_code),
    inspection_contacts(role, contacts(first_name, last_name, email, phone)),
    invoices(number, status, created_at, subtotal_cents, discount_cents, tax_cents, total_cents, amount_paid_cents, invoice_lines(description, quantity, unit_price_cents, amount_cents, sort_order), payments(amount_cents, method, received_at, stripe_payment_intent_id))
  `).eq("public_token", token).maybeSingle();
  const inv = i?.invoices[0];
  if (!i || !i.companies || !inv) notFound();
  const c = i.companies;
  const tz = c.timezone;
  const client = i.inspection_contacts.find((x) => x.role === "client")?.contacts;
  const paid = inv.status === "paid";
  const due = inv.total_cents - inv.amount_paid_cents;
  const logo = logoUrl(c.logo_path);
  const lines = [...inv.invoice_lines].sort((a, b) => a.sort_order - b.sort_order);

  return (
    <main className="mx-auto max-w-3xl bg-white p-8 text-sm text-slate-900 print:p-0">
      <header className="flex items-start justify-between gap-6 border-b-4 pb-6" style={{ borderBottomColor: brandColor(c.brand_color) }}>
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {logo ? <img src={logo} alt={c.name} className="mb-2 h-12 max-w-56 object-contain" /> : <p className="text-lg font-semibold">{c.name}</p>}
          <p className="text-slate-600">{[c.address, c.phone, c.email, c.website].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="text-right">
          <h1 className="text-2xl font-bold">{paid ? "Receipt" : "Invoice"}</h1>
          <p>#{inv.number}</p>
          <p className="text-slate-600">{formatDateTime(inv.created_at, tz).replace(/,? \d{1,2}:\d{2}.*$/, "")}</p>
        </div>
      </header>
      <section className="mt-6 grid grid-cols-2 gap-6">
        <div><p className="text-xs uppercase tracking-wide text-slate-500">Bill to</p><p className="font-medium">{fullName(client)}</p><p className="text-slate-600">{client?.email}</p></div>
        <div><p className="text-xs uppercase tracking-wide text-slate-500">Inspection</p><p className="font-medium">{formatAddress(i.properties)}</p><p className="text-slate-600">#{i.number} · {formatDateTime(i.scheduled_start, tz)}</p></div>
      </section>
      <table className="mt-8 w-full">
        <thead><tr className="border-b border-slate-300 text-left text-xs uppercase tracking-wide text-slate-500"><th className="py-2">Description</th><th className="py-2 text-right">Amount</th></tr></thead>
        <tbody className="divide-y divide-slate-100">
          {lines.map((l, k) => <tr key={k}><td className="py-2">{l.description}{l.quantity > 1 ? ` × ${l.quantity}` : ""}</td><td className="py-2 text-right tabular-nums">{(l.amount_cents ?? 0) < 0 ? "−" : ""}{formatCents(Math.abs(l.amount_cents ?? 0))}</td></tr>)}
        </tbody>
        <tfoot>
          {inv.tax_cents > 0 && <tr><td className="pt-3 text-right">Tax</td><td className="pt-3 text-right tabular-nums">{formatCents(inv.tax_cents)}</td></tr>}
          <tr className="font-semibold"><td className="pt-3 text-right">Total</td><td className="pt-3 text-right tabular-nums">{formatCents(inv.total_cents)}</td></tr>
          {inv.payments.length > 0 && [...inv.payments].sort((a, b) => a.received_at.localeCompare(b.received_at)).map((p, k) => (
            <tr key={k} className="text-slate-600"><td className="pt-1 text-right">{p.amount_cents < 0 ? "Refunded" : "Paid"} {formatDateTime(p.received_at, tz).replace(/,? \d{1,2}:\d{2}.*$/, "")} ({p.stripe_payment_intent_id ? "card" : p.method})</td>
              <td className="pt-1 text-right tabular-nums">{p.amount_cents < 0 ? "" : "−"}{formatCents(Math.abs(p.amount_cents))}</td></tr>
          ))}
          <tr className="text-base font-bold"><td className="pt-3 text-right">{due > 0 ? "Balance due" : "Balance"}</td><td className="pt-3 text-right tabular-nums">{formatCents(Math.max(due, 0))}</td></tr>
        </tfoot>
      </table>
      {paid && <p className="mt-8 rounded-md bg-emerald-50 p-3 text-center font-medium text-emerald-800">Paid in full. Thank you!</p>}
      {c.license_number && <p className="mt-8 text-xs text-slate-500">{c.name} · License {c.license_number}</p>}
    </main>
  );
}
