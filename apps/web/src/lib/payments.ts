import "server-only";
import Stripe from "stripe";
import { createAdminClient } from "./supabase/admin";

export function stripeConfigured() {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

let client: Stripe | null = null;
function stripe() {
  if (!process.env.STRIPE_SECRET_KEY) throw new Error("Stripe is not configured");
  client ??= new Stripe(process.env.STRIPE_SECRET_KEY);
  return client;
}

/** Creates a Stripe Checkout session for the balance due on an inspection's invoice. */
export async function createCheckoutForToken(token: string): Promise<string | null> {
  const db = createAdminClient();
  const { data: i } = await db.from("inspections")
    .select("id, company_id, companies(name, stripe_account_id), properties(street, city), inspection_contacts(role, contacts(email)), invoices(id, status, total_cents, amount_paid_cents)")
    .eq("public_token", token).maybeSingle();
  const invoice = i?.invoices.find((v) => v.status === "open");
  if (!i || !invoice) return null;
  const due = invoice.total_cents - invoice.amount_paid_cents;
  if (due <= 0) return null;

  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const email = i.inspection_contacts.find((c) => c.role === "client")?.contacts?.email ?? undefined;
  const metadata = { invoice_id: invoice.id, inspection_id: i.id, company_id: i.company_id };
  const session = await stripe().checkout.sessions.create(
    {
      mode: "payment",
      customer_email: email,
      line_items: [{
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: due,
          product_data: { name: `Home inspection: ${i.properties?.street ?? ""}, ${i.properties?.city ?? ""}`.trim() },
        },
      }],
      metadata,
      payment_intent_data: { metadata, description: `${i.companies?.name ?? "Inspection"} invoice` },
      success_url: `${site}/r/${token}?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${site}/r/${token}`,
    },
    i.companies?.stripe_account_id ? { stripeAccount: i.companies.stripe_account_id } : undefined,
  );
  await db.from("invoices").update({ stripe_checkout_session_id: session.id }).eq("id", invoice.id);
  return session.url;
}

/** Records a completed checkout as a payment. Safe to call more than once for the same session. */
export async function recordCheckoutSession(session: Stripe.Checkout.Session) {
  if (session.payment_status !== "paid") return;
  const invoiceId = session.metadata?.invoice_id;
  const inspectionId = session.metadata?.inspection_id;
  const companyId = session.metadata?.company_id;
  if (!invoiceId || !companyId) return;
  const intentId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
  if (!intentId) return;

  const db = createAdminClient();
  const { data: invoice } = await db.from("invoices").select("id, company_id").eq("id", invoiceId).maybeSingle();
  if (!invoice || invoice.company_id !== companyId) return;
  const { data: inserted } = await db.from("payments")
    .upsert({ company_id: companyId, invoice_id: invoiceId, amount_cents: session.amount_total ?? 0, method: "card", stripe_payment_intent_id: intentId },
      { onConflict: "stripe_payment_intent_id", ignoreDuplicates: true })
    .select("id");
  if (inserted?.length) {
    await db.from("invoices").update({ stripe_payment_intent_id: intentId }).eq("id", invoiceId);
    await db.from("events").insert({ company_id: companyId, inspection_id: inspectionId ?? null, type: "payment.recorded",
      actor_label: "Client (card, online)", data: { amount_cents: session.amount_total, method: "card" } });
  }
}

/** Used on the success redirect so the portal shows "paid" even before the webhook arrives. */
export async function confirmCheckoutSession(sessionId: string, token: string) {
  if (!stripeConfigured() || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return;
  const db = createAdminClient();
  const { data: i } = await db.from("inspections").select("companies(stripe_account_id), invoices(stripe_checkout_session_id)").eq("public_token", token).maybeSingle();
  if (!i?.invoices.some((v) => v.stripe_checkout_session_id === sessionId)) return;
  const acct = i.companies?.stripe_account_id;
  const session = await stripe().checkout.sessions.retrieve(sessionId, undefined, acct ? { stripeAccount: acct } : undefined);
  await recordCheckoutSession(session);
}

export async function verifyWebhook(body: string, signature: string) {
  return stripe().webhooks.constructEventAsync(body, signature, process.env.STRIPE_WEBHOOK_SECRET ?? "");
}

/** Refunds part or all of a card payment through Stripe (on the company's connected account). */
export async function refundStripePayment(paymentIntentId: string, amountCents: number, stripeAccount: string | null) {
  const refund = await stripe().refunds.create(
    { payment_intent: paymentIntentId, amount: amountCents, reason: "requested_by_customer" },
    stripeAccount ? { stripeAccount } : undefined,
  );
  return refund.id;
}
