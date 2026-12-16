import Link from "next/link";
import { notFound } from "next/navigation";
import { getContext } from "@/lib/session";
import { Badge, Button, Card, Field, Input, LinkButton, PageHeader, Select, Textarea } from "@/components/ui";
import { formatAddress, formatCents, formatDateTime, fullName, STATUS_LABEL, STATUS_STYLE } from "@/lib/format";
import { addNote, createReinspection, deleteInvoiceLine, recordPayment, saveInvoiceLine, sendPaymentLink, setStatus, updateSchedule } from "../actions";
import { RefundForm } from "./refund-form";
import { localDate } from "@his/shared";
import { MessageComposer, type Recipient, type Template } from "@/components/message-composer";
import { MessageThread } from "@/components/message-thread";

const ROLE_LABEL: Record<string, string> = { client: "Client", buyer_agent: "Buyer's agent", listing_agent: "Listing agent", attorney: "Attorney", other: "Other" };

export default async function InspectionPage({ params }: PageProps<"/inspections/[id]">) {
  const { id } = await params;
  const { supabase, company, isOffice } = await getContext();
  const tz = company.timezone;

  const { data: i } = await supabase.from("inspections").select(`
    *, properties(*),
    inspection_services(*),
    inspection_contacts(role, contacts(id, first_name, last_name, email, phone, type, sms_opt_in, agencies(name))),
    inspection_inspectors(member_id, company_members(display_name, color)),
    invoices(*, payments(*), invoice_lines(*)),
    agreements(id, signed_at, sent_at, created_at)
  `).eq("id", id).maybeSingle();
  if (!i) notFound();

  const [{ data: release }, { data: events }, { data: members }, { data: messages }, { data: questions }, { data: services }, { data: related }, { data: templates }] = await Promise.all([
    supabase.rpc("inspection_release_status", { iid: id }).maybeSingle(),
    supabase.from("events").select("*").eq("inspection_id", id).order("created_at", { ascending: false }).limit(50),
    supabase.from("company_members").select("id, display_name").eq("is_active", true).neq("role", "office").order("display_name"),
    supabase.from("messages").select("id, direction, channel, to_address, from_address, subject, body, status, send_at, sent_at, created_at, error, automation_id").eq("inspection_id", id).order("created_at", { ascending: true }).limit(200),
    supabase.from("report_questions").select("id, asked_by, question, answer, answerable, created_at").eq("inspection_id", id).order("created_at", { ascending: false }).limit(50),
    supabase.from("services").select("id, name, base_price_cents").eq("is_active", true).order("kind").order("sort_order"),
    supabase.from("inspections").select("id, number, status, scheduled_start, reinspection_of")
      .or(`reinspection_of.eq.${id}${i.reinspection_of ? `,id.eq.${i.reinspection_of}` : ""}`),
    supabase.from("message_templates").select("id, name, channel, subject, body").order("name"),
  ]);
  const recipients: Recipient[] = i.inspection_contacts.filter((c) => c.contacts).map((c) => ({
    key: `${c.role}:${c.contacts!.id}`, label: `${ROLE_LABEL[c.role] ?? c.role}: ${fullName(c.contacts)}`,
    contactId: c.contacts!.id, email: c.contacts!.email, phone: c.contacts!.phone, smsOptIn: c.contacts!.sms_opt_in,
  }));
  const original = related?.find((r) => r.id === i.reinspection_of);
  const reinspections = (related ?? []).filter((r) => r.reinspection_of === id);

  const p = i.properties!;
  const invoice = i.invoices[0];
  const agreement = i.agreements[0];
  const inspector = i.inspection_inspectors[0];
  const durationMin = i.scheduled_start && i.scheduled_end
    ? Math.round((+new Date(i.scheduled_end) - +new Date(i.scheduled_start)) / 60000)
    : i.inspection_services.reduce((t, s) => t + s.duration_minutes, 0) || 180;
  const timeValue = i.scheduled_start
    ? new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(i.scheduled_start))
    : "09:00";
  const clientLink = `${process.env.NEXT_PUBLIC_SITE_URL ?? ""}/r/${i.public_token}`;

  return (
    <>
      <PageHeader
        title={formatAddress(p)}
        subtitle={<>#{i.number} · {formatDateTime(i.scheduled_start, tz)} · <Badge className={STATUS_STYLE[i.status]}>{STATUS_LABEL[i.status]}</Badge></>}
        actions={
          <form action={setStatus} className="flex gap-2">
            <input type="hidden" name="id" value={i.id} />
            {i.status !== "cancelled" && <LinkButton href={`/inspections/${i.id}/report`}>{i.status === "published" ? "Edit report" : i.status === "in_progress" ? "Continue report" : "Start report"}</LinkButton>}
            {i.status === "requested" && isOffice && <Button name="status" value="confirmed">Confirm booking</Button>}
            {i.status !== "cancelled" && isOffice && <Button variant="secondary" name="status" value="cancelled">Cancel</Button>}
            {i.status === "cancelled" && isOffice && <Button variant="secondary" name="status" value="confirmed">Restore</Button>}
          </form>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {original && (
            <div className="rounded-lg border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900">
              This is a reinspection of <Link className="font-medium underline" href={`/inspections/${original.id}`}>#{original.number}</Link>.
              Its report lists each earlier finding to mark repaired, partially repaired, not repaired or not accessible.
            </div>
          )}
          {isOffice && !i.reinspection_of && (i.status === "published" || i.status === "in_progress" || reinspections.length > 0) && (
            <Card title="Reinspection">
              {reinspections.length > 0 && (
                <ul className="mb-4 space-y-1 text-sm">
                  {reinspections.map((r) => (
                    <li key={r.id}><Link className="underline" href={`/inspections/${r.id}`}>#{r.number}</Link> · {formatDateTime(r.scheduled_start, tz)} · {STATUS_LABEL[r.status]}</li>
                  ))}
                </ul>
              )}
              <form action={createReinspection} className="flex flex-wrap items-end gap-3 text-sm">
                <input type="hidden" name="id" value={i.id} />
                <Field label="Fee">
                  <Select name="service_id" defaultValue={services?.find((x) => /re-?inspect/i.test(x.name))?.id ?? ""}>
                    <option value="">No charge</option>
                    {(services ?? []).map((x) => <option key={x.id} value={x.id}>{x.name} ({formatCents(x.base_price_cents)})</option>)}
                  </Select>
                </Field>
                <Button variant="secondary">Book a reinspection</Button>
                <p className="w-full text-slate-500">Same property, client, agents and inspector. The report starts with every finding from this one (except informational notes) to recheck. You&apos;ll schedule it next.</p>
              </form>
            </Card>
          )}
          <Card title="Property">
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <Fact label="Sq ft" value={p.square_feet?.toLocaleString()} />
              <Fact label="Year built" value={p.year_built} />
              <Fact label="Foundation" value={p.foundation} />
              <Fact label="Beds / baths" value={p.bedrooms || p.bathrooms ? `${p.bedrooms ?? "?"} / ${p.bathrooms ?? "?"}` : null} />
            </dl>
            {i.access_notes && <p className="mt-4 rounded-md bg-amber-50 p-3 text-sm text-amber-900"><strong>Access:</strong> {i.access_notes}</p>}
            {i.internal_notes && <p className="mt-2 text-sm text-slate-600"><strong>Internal:</strong> {i.internal_notes}</p>}
          </Card>

          <Card title="People">
            <ul className="divide-y divide-slate-100 text-sm">
              {i.inspection_contacts.map((ic) => ic.contacts && (
                <li key={ic.contacts.id + ic.role} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div>
                    <Link className="font-medium hover:underline" href={`/contacts/${ic.contacts.id}`}>{fullName(ic.contacts)}</Link>
                    <span className="ml-2 text-xs text-slate-500">{ROLE_LABEL[ic.role]}{ic.contacts.agencies?.name ? ` · ${ic.contacts.agencies.name}` : ""}</span>
                  </div>
                  <div className="flex gap-4 text-slate-600">
                    {ic.contacts.phone && <a href={`tel:${ic.contacts.phone}`}>{ic.contacts.phone}</a>}
                    {ic.contacts.email && <a href={`mailto:${ic.contacts.email}`}>{ic.contacts.email}</a>}
                  </div>
                </li>
              ))}
            </ul>
          </Card>

          <Card title={invoice ? `Invoice #${invoice.number}` : "Services"} actions={invoice ? <span className="flex items-center gap-3 text-sm">
              <Badge className={invoice.status === "paid" ? "bg-emerald-100 text-emerald-800" : invoice.status === "refunded" ? "bg-slate-200 text-slate-700" : "bg-amber-100 text-amber-800"}>{invoice.status === "open" ? (invoice.amount_paid_cents > 0 ? "Partly paid" : "Unpaid") : invoice.status[0]!.toUpperCase() + invoice.status.slice(1)}</Badge>
              <a className="text-slate-600 underline" href={`/r/${i.public_token}/invoice.pdf`}>{invoice.status === "paid" ? "Receipt PDF" : "Invoice PDF"}</a>
            </span> : undefined}>
            {invoice ? (
              <>
                <ul className="divide-y divide-slate-100 text-sm">
                  {[...invoice.invoice_lines].sort((a, b) => a.sort_order - b.sort_order).map((l) => isOffice ? (
                    <li key={l.id} className="flex items-center gap-2 py-1.5">
                      <form action={saveInvoiceLine} className="flex flex-1 items-center gap-2">
                        <input type="hidden" name="invoice_id" value={invoice.id} /><input type="hidden" name="line_id" value={l.id} />
                        <Input name="description" aria-label="Line description" defaultValue={l.description} className="flex-1 py-1" />
                        <Input name="amount" aria-label="Line amount" defaultValue={((l.amount_cents ?? 0) / 100).toFixed(2)} className="w-24 py-1 text-right tabular-nums" />
                        <Button variant="ghost" className="px-2 py-1 text-xs">Save</Button>
                      </form>
                      <form action={deleteInvoiceLine}><input type="hidden" name="invoice_id" value={invoice.id} /><input type="hidden" name="line_id" value={l.id} />
                        <button className="px-1 text-slate-400 hover:text-rose-700" aria-label={`Remove ${l.description}`}>×</button></form>
                    </li>
                  ) : (
                    <li key={l.id} className="flex justify-between py-2"><span>{l.description}</span><span className="tabular-nums">{formatCents(l.amount_cents ?? 0)}</span></li>
                  ))}
                </ul>
                {isOffice && invoice.status !== "void" && (
                  <form action={saveInvoiceLine} className="mt-2 flex items-center gap-2 text-sm">
                    <input type="hidden" name="invoice_id" value={invoice.id} />
                    <Input name="description" aria-label="New line description" placeholder="Add a fee or discount (e.g. Trip charge, or −50 for a discount)" className="flex-1 py-1" required />
                    <Input name="amount" aria-label="New line amount" placeholder="0.00" className="w-24 py-1 text-right" required />
                    <Button variant="secondary" className="py-1 text-xs">Add line</Button>
                  </form>
                )}
                <table className="mt-3 w-full text-sm"><tbody>
                  {invoice.discount_cents > 0 && <tr><td className="py-1 text-slate-600">Discounts</td><td className="py-1 text-right tabular-nums text-slate-600">−{formatCents(invoice.discount_cents)}</td></tr>}
                  <tr className="font-semibold"><td className="py-1">Total</td><td className="py-1 text-right tabular-nums">{formatCents(invoice.total_cents)}</td></tr>
                  <tr><td className="py-1 text-slate-600">Paid</td><td className="py-1 text-right tabular-nums text-slate-600">{formatCents(invoice.amount_paid_cents)}</td></tr>
                  {invoice.refunded_cents > 0 && <tr><td className="py-1 text-rose-700">Refunded</td><td className="py-1 text-right tabular-nums text-rose-700">{formatCents(invoice.refunded_cents)}</td></tr>}
                  {invoice.total_cents - invoice.amount_paid_cents > 0 && <tr className="font-medium"><td className="py-1">Balance due</td><td className="py-1 text-right tabular-nums">{formatCents(invoice.total_cents - invoice.amount_paid_cents)}</td></tr>}
                </tbody></table>
                {invoice.payments.length > 0 && (
                  <ul className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-sm">
                    {[...invoice.payments].sort((a, b) => a.received_at.localeCompare(b.received_at)).map((p) => {
                      const refunded = invoice.payments.filter((r) => r.refund_of === p.id).reduce((t, r) => t - r.amount_cents, 0);
                      return (
                        <li key={p.id} className="flex flex-wrap items-center justify-between gap-2">
                          <span className={p.amount_cents < 0 ? "text-rose-700" : ""}>
                            {p.amount_cents < 0 ? "Refund" : "Payment"} · {p.amount_cents < 0 && p.stripe_refund_id ? "to card" : p.method === "card" && p.stripe_payment_intent_id ? "card online" : p.method}{p.notes ? ` · ${p.notes}` : ""} · {formatDateTime(p.received_at, tz)}
                          </span>
                          <span className="flex items-center gap-3">
                            <span className={`tabular-nums ${p.amount_cents < 0 ? "text-rose-700" : ""}`}>{p.amount_cents < 0 ? "−" : ""}{formatCents(Math.abs(p.amount_cents))}</span>
                            {isOffice && p.amount_cents > 0 && p.amount_cents - refunded > 0 && <RefundForm paymentId={p.id} maxCents={p.amount_cents - refunded} online={!!p.stripe_payment_intent_id} />}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </>
            ) : (
              <table className="w-full text-sm"><tbody className="divide-y divide-slate-100">
                {i.inspection_services.map((s) => <tr key={s.id}><td className="py-2">{s.name}</td><td className="py-2 text-right tabular-nums">{formatCents(s.price_cents)}</td></tr>)}
              </tbody></table>
            )}
            {invoice && isOffice && invoice.status !== "paid" && invoice.total_cents > invoice.amount_paid_cents && (
              <form action={recordPayment} className="mt-4 flex flex-wrap items-end gap-2 border-t border-slate-100 pt-4">
                <input type="hidden" name="invoice_id" value={invoice.id} />
                <input type="hidden" name="inspection_id" value={i.id} />
                <Field label="Amount ($)"><Input name="amount" defaultValue={((invoice.total_cents - invoice.amount_paid_cents) / 100).toFixed(2)} className="w-28" /></Field>
                <Field label="Method">
                  <Select name="method" defaultValue="check"><option value="check">Check</option><option value="cash">Cash</option><option value="card">Card (in person)</option><option value="ach">ACH</option><option value="other">Other</option></Select>
                </Field>
                <Field label="Note"><Input name="notes" placeholder="Check #" /></Field>
                <Button variant="secondary">Record payment</Button>
              </form>
            )}
            {invoice && isOffice && invoice.total_cents > invoice.amount_paid_cents && (
              <form action={sendPaymentLink} className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                <input type="hidden" name="inspection_id" value={i.id} />
                <span className="text-slate-600">Send the client a link to pay online:</span>
                <Button variant="ghost" name="channel" value="email" className="py-1 text-xs">Email it</Button>
                <Button variant="ghost" name="channel" value="sms" className="py-1 text-xs">Text it</Button>
              </form>
            )}
          </Card>

          {isOffice && (
            <Card title="Messages">
              <div className="flex max-h-96 flex-col-reverse overflow-y-auto"><MessageThread messages={messages ?? []} tz={tz} /></div>
              {recipients.length > 0 && (
                <div className="mt-4 border-t border-slate-100 pt-4">
                  <MessageComposer recipients={recipients} templates={(templates ?? []) as Template[]} inspectionId={i.id} />
                </div>
              )}
            </Card>
          )}

          {(questions ?? []).length > 0 && (
            <Card title={`Questions about the report (${questions!.length})`}>
              <ul className="space-y-3 text-sm">
                {questions!.map((q) => (
                  <li key={q.id}>
                    <p className="font-medium">{q.question} <span className="text-xs font-normal text-slate-500">· {q.asked_by} · {formatDateTime(q.created_at, tz)}</span></p>
                    <p className={q.answerable ? "text-slate-600" : "text-amber-700"}>{q.answerable ? "" : "Not in the report: "}{q.answer}</p>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card title="Activity">
            <form action={addNote} className="mb-4 flex gap-2">
              <input type="hidden" name="id" value={i.id} />
              <Textarea name="note" placeholder="Add a note" className="min-h-10" />
              <Button variant="secondary">Add</Button>
            </form>
            <ul className="space-y-2 text-sm">
              {(events ?? []).map((e) => (
                <li key={e.id} className="flex gap-3">
                  <span className="w-36 shrink-0 text-xs text-slate-500">{formatDateTime(e.created_at, tz)}</span>
                  <span>{describeEvent(e.type, e.data as Record<string, unknown>)}{e.actor_label ? <span className="text-slate-500"> · {e.actor_label}</span> : null}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Report release">
            <ul className="space-y-2 text-sm">
              <Check ok={!!release?.agreement_signed} label={agreement ? (agreement.signed_at ? `Agreement signed ${formatDateTime(agreement.signed_at, tz)}` : "Agreement not signed yet") : "No agreement"} required={company.require_signed_agreement} />
              <Check ok={!!release?.paid} label={release?.paid ? "Paid in full" : "Not paid yet"} required={company.require_payment} />
              <Check ok={!!release?.is_published} label={release?.is_published ? "Report published" : "Report not published"} required />
            </ul>
            <p className="mt-3 text-xs text-slate-500">The client sees the report only when every required item is done.</p>
            <div className="mt-3">
              <Field label="Client link (agreement, payment, report)"><Input readOnly value={clientLink} /></Field>
            </div>
          </Card>

          {isOffice && (
            <Card title="Schedule">
              <form action={updateSchedule} className="grid gap-3">
                <input type="hidden" name="id" value={i.id} />
                <Field label="Date"><Input type="date" name="date" defaultValue={i.scheduled_start ? localDate(new Date(i.scheduled_start), tz) : ""} /></Field>
                <Field label="Start"><Input type="time" name="time" step={900} defaultValue={timeValue} /></Field>
                <Field label="Duration (minutes)"><Input name="duration_minutes" inputMode="numeric" defaultValue={durationMin} /></Field>
                <Field label="Inspector">
                  <Select name="member_id" defaultValue={inspector?.member_id ?? ""}>
                    <option value="">Unassigned</option>
                    {(members ?? []).map((m) => <option key={m.id} value={m.id}>{m.display_name}</option>)}
                  </Select>
                </Field>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="notify" defaultChecked /> Tell the client and agent if the time changes</label>
                <Button variant="secondary">Save schedule</Button>
              </form>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

function Fact({ label, value }: { label: string; value: unknown }) {
  return <div><dt className="text-xs text-slate-500">{label}</dt><dd className="font-medium capitalize">{value == null || value === "" ? "—" : String(value)}</dd></div>;
}

function Check({ ok, label, required }: { ok: boolean; label: string; required: boolean }) {
  return (
    <li className="flex items-center gap-2">
      <span className={`flex h-5 w-5 items-center justify-center rounded-full text-xs ${ok ? "bg-emerald-500 text-white" : "bg-slate-200 text-slate-500"}`}>{ok ? "✓" : ""}</span>
      <span className={required || ok ? "" : "text-slate-400"}>{label}{!required && " (not required)"}</span>
    </li>
  );
}

function describeEvent(type: string, data: Record<string, unknown>) {
  switch (type) {
    case "inspection.created": return `Inspection created (${String(data.source ?? "office")})`;
    case "inspection.rescheduled": return "Schedule changed";
    case "inspection.confirmed": return "Booking confirmed";
    case "inspection.cancelled": return "Inspection cancelled";
    case "payment.recorded": return `Payment recorded: ${formatCents(Number(data.amount_cents ?? 0))} (${String(data.method)})`;
    case "agreement.signed": return "Agreement signed";
    case "note": return String(data.note ?? "");
    default: return type;
  }
}
