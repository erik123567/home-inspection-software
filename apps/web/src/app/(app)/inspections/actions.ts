"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { notifyBooked, notifyRescheduled } from "@/lib/messaging";
import { getContext, requireOffice } from "@/lib/session";
import { createOrder, priceOrder, type PropertyInput } from "@/lib/orders";
import { int, str, centsFromDollars } from "@/lib/format";
import { zonedToUtc, type Quote } from "@his/shared";
import type { Enums } from "@his/db";

const FOUNDATIONS = ["basement", "crawlspace", "slab", "other"] as const;

function propertyFrom(form: FormData): PropertyInput {
  const f = str(form.get("foundation"));
  return {
    street: String(form.get("street") ?? "").trim(),
    unit: str(form.get("unit")),
    city: String(form.get("city") ?? "").trim(),
    state_code: (str(form.get("state_code")) ?? "MD").toUpperCase().slice(0, 2),
    postal_code: String(form.get("postal_code") ?? "").trim(),
    square_feet: int(form.get("square_feet")),
    year_built: int(form.get("year_built")),
    foundation: f && (FOUNDATIONS as readonly string[]).includes(f) ? (f as Enums<"foundation_type">) : null,
  };
}

export async function previewQuote(form: FormData): Promise<Quote> {
  const { supabase, company } = await getContext();
  const ids = form.getAll("service_ids").map(String);
  return priceOrder(supabase, company.id, ids, propertyFrom(form));
}

export async function createInspection(_: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const { supabase, company, userId } = await requireOffice();
  const property = propertyFrom(form);
  if (!property.street || !property.city) return { error: "Enter the property address." };
  const firstName = String(form.get("client_first_name") ?? "").trim();
  const clientId = str(form.get("client_id"));
  if (!firstName && !clientId) return { error: "Enter the client's name or pick an existing client." };

  const date = str(form.get("date"));
  const time = str(form.get("time"));
  const start = date && time ? zonedToUtc(date, time, company.timezone) : null;

  let id: string;
  try {
    const res = await createOrder(supabase, {
      companyId: company.id,
      property,
      serviceIds: form.getAll("service_ids").map(String),
      client: { id: clientId, first_name: firstName, last_name: String(form.get("client_last_name") ?? "").trim(),
        email: str(form.get("client_email")), phone: str(form.get("client_phone")) },
      buyerAgent: str(form.get("buyer_agent_id")) ? { id: str(form.get("buyer_agent_id")), first_name: "", last_name: "" } : null,
      listingAgent: str(form.get("listing_agent_id")) ? { id: str(form.get("listing_agent_id")), first_name: "", last_name: "" } : null,
      start,
      memberId: str(form.get("member_id")),
      status: start ? "confirmed" : "requested",
      source: "office",
      accessNotes: str(form.get("access_notes")),
      internalNotes: str(form.get("internal_notes")),
      discountCents: centsFromDollars(form.get("discount")),
      createdBy: userId,
    });
    id = res.id;
    after(() => notifyBooked(res.id));
  } catch (e) {
    console.error("createInspection failed", e);
    const message = e && typeof e === "object" && "message" in e ? String(e.message) : "";
    return { error: message || "Could not create the inspection." };
  }
  revalidatePath("/dashboard");
  redirect(`/inspections/${id}`);
}

export async function updateSchedule(form: FormData) {
  const { supabase, company, userId } = await requireOffice();
  const id = String(form.get("id"));
  const date = str(form.get("date"));
  const time = str(form.get("time"));
  const minutes = int(form.get("duration_minutes")) ?? 180;
  const memberId = str(form.get("member_id"));
  const start = date && time ? zonedToUtc(date, time, company.timezone) : null;
  const end = start ? new Date(start.getTime() + minutes * 60_000) : null;
  const { data: before } = await supabase.from("inspections").select("scheduled_start").eq("id", id).maybeSingle();
  const moved = !!start && !!before?.scheduled_start && new Date(before.scheduled_start).getTime() !== start.getTime();

  await supabase.from("inspections").update({
    scheduled_start: start?.toISOString() ?? null, scheduled_end: end?.toISOString() ?? null,
  }).eq("id", id);

  await supabase.from("inspection_inspectors").delete().eq("inspection_id", id);
  if (memberId) await supabase.from("inspection_inspectors").insert({ company_id: company.id, inspection_id: id, member_id: memberId });
  await supabase.from("events").insert({ company_id: company.id, inspection_id: id, actor_user_id: userId, type: "inspection.rescheduled",
    data: { start: start?.toISOString() ?? null, member_id: memberId } });
  if (moved && form.get("notify") === "on") after(() => notifyRescheduled(id));
  revalidatePath(`/inspections/${id}`);
}

type MoveCheck = { ok: boolean; error?: string; label?: string; conflicts: string[] };

/** What happens if an inspection is dragged to a new time: the new time and anything it overlaps. */
export async function checkMove(id: string, date: string, time: string, memberId?: string | null): Promise<MoveCheck> {
  const { supabase, company } = await requireOffice();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return { ok: false, error: "Bad time.", conflicts: [] };
  const { data: j } = await supabase.from("inspections").select("id, number, scheduled_start, scheduled_end, inspection_inspectors(member_id)").eq("id", id).maybeSingle();
  if (!j?.scheduled_start) return { ok: false, error: "Inspection not found.", conflicts: [] };
  const minutes = j.scheduled_end ? (+new Date(j.scheduled_end) - +new Date(j.scheduled_start)) / 60_000 : 180;
  const start = zonedToUtc(date, time, company.timezone);
  const end = new Date(start.getTime() + minutes * 60_000);
  const members = memberId ? [memberId] : j.inspection_inspectors.map((a) => a.member_id);
  const conflicts: string[] = [];
  if (members.length) {
    const [{ data: overlapping }, { data: off }] = await Promise.all([
      supabase.from("inspections").select("number, scheduled_start, properties(street), inspection_inspectors!inner(member_id)")
        .neq("id", id).neq("status", "cancelled").in("inspection_inspectors.member_id", members)
        .lt("scheduled_start", end.toISOString()).gt("scheduled_end", start.toISOString()),
      supabase.from("time_off").select("reason, member_id").in("member_id", members).lt("starts_at", end.toISOString()).gt("ends_at", start.toISOString()),
    ]);
    for (const o of overlapping ?? []) conflicts.push(`Overlaps #${o.number} at ${new Intl.DateTimeFormat("en-US", { timeZone: company.timezone, hour: "numeric", minute: "2-digit" }).format(new Date(o.scheduled_start!))} (${o.properties?.street ?? ""})`);
    for (const t of off ?? []) conflicts.push(`Inspector has time off${t.reason ? ` (${t.reason})` : ""}`);
  }
  const label = new Intl.DateTimeFormat("en-US", { timeZone: company.timezone, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(start);
  return { ok: true, label: `#${j.number} to ${label}`, conflicts };
}

/** Moves an inspection to a new start time (same length), optionally to another inspector, and tells people if asked. */
export async function moveInspection(id: string, date: string, time: string, notify: boolean, memberId?: string | null): Promise<{ error?: string }> {
  const { supabase, company, userId } = await requireOffice();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return { error: "Bad time." };
  const { data: j } = await supabase.from("inspections").select("scheduled_start, scheduled_end, status, inspection_inspectors(member_id)").eq("id", id).maybeSingle();
  if (!j?.scheduled_start) return { error: "Inspection not found." };
  if (["completed", "published", "cancelled"].includes(j.status)) return { error: "This inspection is already done or cancelled." };
  const minutes = j.scheduled_end ? (+new Date(j.scheduled_end) - +new Date(j.scheduled_start)) / 60_000 : 180;
  const start = zonedToUtc(date, time, company.timezone);
  const { error } = await supabase.from("inspections").update({
    scheduled_start: start.toISOString(), scheduled_end: new Date(start.getTime() + minutes * 60_000).toISOString(),
  }).eq("id", id);
  if (error) return { error: error.message };
  const reassign = memberId && !j.inspection_inspectors.some((a) => a.member_id === memberId);
  if (reassign) {
    await supabase.from("inspection_inspectors").delete().eq("inspection_id", id);
    await supabase.from("inspection_inspectors").insert({ company_id: company.id, inspection_id: id, member_id: memberId });
  }
  await supabase.from("events").insert({ company_id: company.id, inspection_id: id, actor_user_id: userId, type: "inspection.rescheduled",
    data: { start: start.toISOString(), from: j.scheduled_start, ...(reassign ? { member_id: memberId } : {}), via: "calendar" } });
  if (notify && start.getTime() !== new Date(j.scheduled_start).getTime()) after(() => notifyRescheduled(id));
  revalidatePath("/calendar");
  revalidatePath(`/inspections/${id}`);
  return {};
}

export async function setStatus(form: FormData) {
  const { supabase, company, userId } = await getContext();
  const id = String(form.get("id"));
  const status = String(form.get("status")) as Enums<"inspection_status">;
  const patch: { status: Enums<"inspection_status">; cancelled_at?: string | null; cancel_reason?: string | null } = { status };
  if (status === "cancelled") { patch.cancelled_at = new Date().toISOString(); patch.cancel_reason = str(form.get("reason")); }
  await supabase.from("inspections").update(patch).eq("id", id);
  await supabase.from("events").insert({ company_id: company.id, inspection_id: id, actor_user_id: userId, type: `inspection.${status}` });
  revalidatePath(`/inspections/${id}`);
}

export async function recordPayment(form: FormData) {
  const { supabase, company, userId } = await requireOffice();
  const invoiceId = String(form.get("invoice_id"));
  const inspectionId = String(form.get("inspection_id"));
  const amount = centsFromDollars(form.get("amount"));
  if (amount <= 0) return;
  await supabase.from("payments").insert({
    company_id: company.id, invoice_id: invoiceId, amount_cents: amount,
    method: String(form.get("method") ?? "check") as "check", notes: str(form.get("notes")),
  });
  await supabase.from("events").insert({ company_id: company.id, inspection_id: inspectionId, actor_user_id: userId,
    type: "payment.recorded", data: { amount_cents: amount, method: String(form.get("method")) } });
  revalidatePath(`/inspections/${inspectionId}`);
}

export async function addNote(form: FormData) {
  const { supabase, company, userId } = await getContext();
  const id = String(form.get("id"));
  const note = str(form.get("note"));
  if (!note) return;
  await supabase.from("events").insert({ company_id: company.id, inspection_id: id, actor_user_id: userId, type: "note", data: { note } });
  revalidatePath(`/inspections/${id}`);
}

/** Books a reinspection of an inspection: same property, people and inspector, and a report built from the earlier findings. */
export async function createReinspection(form: FormData) {
  const { supabase, company, userId } = await requireOffice();
  const origId = String(form.get("id"));
  const { data: o } = await supabase.from("inspections").select(`
    id, number, property_id, properties(*),
    inspection_contacts(role, contacts(id, first_name, last_name, email, phone)),
    inspection_inspectors(member_id, is_lead), reports(id)
  `).eq("id", origId).maybeSingle();
  if (!o?.properties || !o.reports) return;
  const person = (role: string) => {
    const c = o.inspection_contacts.find((x) => x.role === role)?.contacts;
    return c ? { id: c.id, first_name: c.first_name, last_name: c.last_name, email: c.email, phone: c.phone } : null;
  };
  const pr = o.properties;
  const property: PropertyInput = { street: pr.street, unit: pr.unit, city: pr.city, state_code: pr.state_code, postal_code: pr.postal_code,
    square_feet: pr.square_feet, year_built: pr.year_built, foundation: pr.foundation };
  const lead = o.inspection_inspectors.find((x) => x.is_lead) ?? o.inspection_inspectors[0];
  const serviceId = str(form.get("service_id"));

  const res = await createOrder(supabase, {
    companyId: company.id,
    property,
    propertyId: o.property_id,
    serviceIds: serviceId ? [serviceId] : [],
    client: person("client") ?? { first_name: "", last_name: "" },
    buyerAgent: person("buyer_agent"),
    listingAgent: person("listing_agent"),
    start: null,
    memberId: lead?.member_id ?? null,
    status: "requested",
    source: "office",
    internalNotes: `Reinspection of #${o.number}`,
    createdBy: userId,
  });
  await supabase.from("inspections").update({ reinspection_of: o.id }).eq("id", res.id);
  const { error } = await supabase.rpc("start_reinspection_report", { p_inspection_id: res.id });
  if (error) console.error("start_reinspection_report failed", error);
  // Back to "requested" until it's scheduled; building the report marks it in progress.
  await supabase.from("inspections").update({ status: "requested" }).eq("id", res.id);
  revalidatePath("/dashboard");
  redirect(`/inspections/${res.id}`);
}

// ---------------------------------------------------------------------------
// Invoice lines and refunds. Totals follow the lines (database trigger).
// ---------------------------------------------------------------------------

async function invoiceOfThisCompany(invoiceId: string) {
  const { supabase, company, userId } = await requireOffice();
  const { data: inv } = await supabase.from("invoices").select("id, inspection_id, status").eq("id", invoiceId).maybeSingle();
  return { supabase, company, userId, inv };
}

export async function saveInvoiceLine(form: FormData) {
  const { supabase, company, userId, inv } = await invoiceOfThisCompany(String(form.get("invoice_id")));
  if (!inv || inv.status === "void") return;
  const id = str(form.get("line_id"));
  const description = String(form.get("description") ?? "").trim().slice(0, 200);
  const raw = String(form.get("amount") ?? "").replace(/[$,\s]/g, "");
  const cents = Math.round(Number(raw) * 100);
  if (!description || !Number.isFinite(cents)) return;
  if (id) {
    await supabase.from("invoice_lines").update({ description, unit_price_cents: cents, quantity: 1 }).eq("id", id).eq("invoice_id", inv.id);
  } else {
    const { count } = await supabase.from("invoice_lines").select("id", { count: "exact", head: true }).eq("invoice_id", inv.id);
    await supabase.from("invoice_lines").insert({ company_id: company.id, invoice_id: inv.id, description, unit_price_cents: cents, sort_order: count ?? 0 });
  }
  await supabase.from("events").insert({ company_id: company.id, inspection_id: inv.inspection_id, actor_user_id: userId, type: "invoice.changed", data: { description, amount_cents: cents } });
  if (inv.inspection_id) revalidatePath(`/inspections/${inv.inspection_id}`);
}

export async function deleteInvoiceLine(form: FormData) {
  const { supabase, inv } = await invoiceOfThisCompany(String(form.get("invoice_id")));
  if (!inv) return;
  await supabase.from("invoice_lines").delete().eq("id", String(form.get("line_id"))).eq("invoice_id", inv.id);
  if (inv.inspection_id) revalidatePath(`/inspections/${inv.inspection_id}`);
}

/** Refunds a payment: through Stripe for card payments made online, otherwise just recorded. */
export async function refundPayment(_prev: { error?: string } | undefined, form: FormData): Promise<{ error?: string; ok?: boolean }> {
  const { supabase, company, userId } = await requireOffice();
  const paymentId = String(form.get("payment_id"));
  const { data: p } = await supabase.from("payments").select("id, invoice_id, amount_cents, method, stripe_payment_intent_id, invoices(inspection_id)").eq("id", paymentId).maybeSingle();
  if (!p || p.amount_cents <= 0) return { error: "Payment not found." };
  const { data: prior } = await supabase.from("payments").select("amount_cents").eq("refund_of", p.id);
  const left = p.amount_cents + (prior ?? []).reduce((s, r) => s + r.amount_cents, 0);
  const amount = centsFromDollars(form.get("amount"));
  if (amount <= 0 || amount > left) return { error: `You can refund up to ${(left / 100).toFixed(2)}.` };
  let refundId: string | null = null;
  if (p.stripe_payment_intent_id) {
    const { stripeConfigured, refundStripePayment } = await import("@/lib/payments");
    if (!stripeConfigured()) return { error: "Stripe isn't set up, so this card payment can't be refunded from here." };
    try {
      refundId = await refundStripePayment(p.stripe_payment_intent_id, amount, company.stripe_account_id);
    } catch (e) {
      return { error: e instanceof Error ? `Stripe: ${e.message}` : "Stripe refused the refund." };
    }
  }
  const { error } = await supabase.from("payments").insert({
    company_id: company.id, invoice_id: p.invoice_id, amount_cents: -amount, method: p.method, refund_of: p.id,
    stripe_refund_id: refundId, notes: str(form.get("notes")),
  });
  if (error) return { error: error.message };
  const inspectionId = p.invoices?.inspection_id;
  await supabase.from("events").insert({ company_id: company.id, inspection_id: inspectionId ?? null, actor_user_id: userId, type: "payment.refunded", data: { amount_cents: amount, stripe: !!refundId } });
  if (inspectionId) revalidatePath(`/inspections/${inspectionId}`);
  return { ok: true };
}

/** Emails or texts the client a link to pay the balance online. */
export async function sendPaymentLink(form: FormData) {
  const { supabase, company, userId } = await requireOffice();
  const inspectionId = String(form.get("inspection_id"));
  const channel = form.get("channel") === "sms" ? "sms" : "email";
  const { data: i } = await supabase.from("inspections")
    .select("id, inspection_contacts(role, contacts(id, email, phone, sms_opt_in)), invoices(total_cents, amount_paid_cents)").eq("id", inspectionId).maybeSingle();
  const client = i?.inspection_contacts.find((c) => c.role === "client")?.contacts;
  const inv = i?.invoices[0];
  const to = channel === "sms" ? (client?.sms_opt_in ? client.phone : null) : client?.email;
  if (!i || !inv || !client || !to) return;
  const due = "$" + ((inv.total_cents - inv.amount_paid_cents) / 100).toFixed(2);
  const { sendManual } = await import("@/lib/messaging");
  const { createAdminClient } = await import("@/lib/supabase/admin");
  await sendManual(createAdminClient(), {
    companyId: company.id, inspectionId, contactId: client.id, channel, to, sentBy: userId,
    subject: "Your inspection balance: {{property_address}}",
    body: channel === "sms"
      ? `Hi {{client_first_name}}, your balance of ${due} for the inspection at {{property_address}} can be paid here: {{client_portal_link}}`
      : `Hi {{client_first_name}},\n\nYour balance of ${due} for the inspection at {{property_address}} can be paid online here:\n{{client_portal_link}}\n\nThank you,\n{{company_name}}`,
  });
  revalidatePath(`/inspections/${inspectionId}`);
}
