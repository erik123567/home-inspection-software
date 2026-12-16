import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card } from "@/components/ui";
import { formatAddress, formatCents, formatDateTime, fullName } from "@/lib/format";
import { SignForm } from "./sign-form";
import { payOnline } from "./actions";
import { confirmCheckoutSession, stripeConfigured } from "@/lib/payments";
import { Button } from "@/components/ui";

export const metadata = { title: "Your inspection", robots: { index: false } };

// Client portal: booking details, agreement to sign, payment, and (once released) the report.
export default async function ClientPortal({ params, searchParams }: PageProps<"/r/[token]">) {
  const { token } = await params;
  const { booked, session_id } = await searchParams;
  if (!/^[a-f0-9]{36}$/.test(token)) notFound();
  if (typeof session_id === "string") await confirmCheckoutSession(session_id, token);
  const db = createAdminClient();
  const { data: i } = await db.from("inspections").select(`
    id, status, scheduled_start, total_cents, company_id,
    companies(name, phone, email, timezone, require_signed_agreement, require_payment),
    properties(street, unit, city, state_code, postal_code),
    inspection_services(name, price_cents),
    inspection_contacts(role, contacts(first_name, last_name)),
    inspection_inspectors(company_members(display_name, phone)),
    agreements(id, rendered_body, signed_at),
    invoices(id, status, total_cents, amount_paid_cents)
  `).eq("public_token", token).maybeSingle();
  if (!i || !i.companies) notFound();

  const { data: release } = await db.rpc("inspection_release_status", { iid: i.id }).maybeSingle();
  const c = i.companies;
  const client = i.inspection_contacts.find((x) => x.role === "client")?.contacts;
  const agreement = i.agreements[0];
  const invoice = i.invoices[0];
  const due = invoice ? invoice.total_cents - invoice.amount_paid_cents : 0;
  const inspector = i.inspection_inspectors[0]?.company_members;

  return (
    <main className="mx-auto max-w-2xl space-y-6 p-4 sm:p-8">
      <header>
        <p className="text-sm text-slate-500">{c.name}</p>
        <h1 className="text-2xl font-semibold">{formatAddress(i.properties)}</h1>
        <p className="text-slate-600">{i.status === "cancelled" ? "Cancelled" : formatDateTime(i.scheduled_start, c.timezone)}{inspector ? ` · Inspector: ${inspector.display_name}` : ""}</p>
      </header>

      {booked && <p className="rounded-md bg-emerald-50 p-4 text-sm text-emerald-900">You&apos;re booked. Please sign the agreement below{c.require_payment ? " and pay before your report is released" : ""}. We&apos;ve saved this page; the link is also in your confirmation email.</p>}

      <Card title="What's included">
        <ul className="space-y-1 text-sm">
          {i.inspection_services.map((s) => <li key={s.name} className="flex justify-between"><span>{s.name}</span><span className="tabular-nums">{formatCents(s.price_cents)}</span></li>)}
          <li className="flex justify-between border-t border-slate-200 pt-2 font-semibold"><span>Total</span><span className="tabular-nums">{formatCents(i.total_cents ?? 0)}</span></li>
        </ul>
      </Card>

      {agreement && (
        <Card title={agreement.signed_at ? `Agreement signed ${formatDateTime(agreement.signed_at, c.timezone)}` : "Step 1: Sign your inspection agreement"}>
          <pre className="mb-4 max-h-96 overflow-y-auto whitespace-pre-wrap rounded-md bg-slate-50 p-4 font-sans text-sm leading-relaxed">{agreement.rendered_body}</pre>
          {!agreement.signed_at && <SignForm token={token} agreementId={agreement.id} defaultName={fullName(client)} />}
        </Card>
      )}

      {invoice && (
        <Card title={due <= 0 ? "Paid in full. Thank you!" : `Step 2: Pay ${formatCents(due)}`}>
          {due > 0 && (stripeConfigured()
            ? <form action={payOnline}><input type="hidden" name="token" value={token} /><Button>Pay {formatCents(due)} by card</Button><p className="mt-2 text-xs text-slate-500">Secure checkout by Stripe.</p></form>
            : <p className="text-sm text-slate-600">You can pay your inspector by check or card at the inspection{c.phone ? `, or call ${c.phone}` : ""}.</p>)}
          <p className={due > 0 ? "mt-3 text-sm" : "text-sm"}><a className="underline" href={`/r/${token}/invoice.pdf`}>Download {due <= 0 ? "receipt" : "invoice"} (PDF)</a></p>
        </Card>
      )}

      <Card title="Your report">
        {release?.releasable
          ? <div className="flex flex-wrap gap-2"><a className="rounded-md bg-slate-900 px-3.5 py-2 text-sm font-medium text-white" href={`/r/${token}/report`}>View report</a><a className="rounded-md border border-slate-300 px-3.5 py-2 text-sm font-medium" href={`/r/${token}/report.pdf`}>Download PDF</a><a className="rounded-md border border-slate-300 px-3.5 py-2 text-sm font-medium" href={`/r/${token}/repairs`}>Build a repair request</a></div>
          : <p className="text-sm text-slate-600">Your report will appear here after the inspection{c.require_signed_agreement || c.require_payment ? `, once the agreement is signed${c.require_payment ? " and payment is received" : ""}` : ""}.</p>}
      </Card>

      <footer className="text-center text-xs text-slate-400">{c.name}{c.phone ? ` · ${c.phone}` : ""}{c.email ? ` · ${c.email}` : ""}</footer>
    </main>
  );
}
