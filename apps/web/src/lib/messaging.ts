import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@his/db";
import { renderMergeFields } from "@his/shared";
import { formatAddress, formatDateTime, fullName } from "./format";
import { createAdminClient } from "./supabase/admin";
import { brandedEmailHtml } from "./branding";

type DB = SupabaseClient<Database>;
type Trigger = Tables<"automations">["trigger"];

// ---------------------------------------------------------------------------
// Providers. Email via Resend or Postmark, SMS via Twilio. All plain HTTPS calls.
// ---------------------------------------------------------------------------

export function emailConfigured() {
  return Boolean(process.env.RESEND_API_KEY || process.env.POSTMARK_SERVER_TOKEN) && Boolean(process.env.EMAIL_FROM);
}
export function smsConfigured() {
  return Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER);
}

async function sendEmail(to: string, subject: string, text: string, replyTo?: string | null, html?: string): Promise<string> {
  const from = process.env.EMAIL_FROM!;
  if (process.env.RESEND_API_KEY) {
    const res = await fetch(`${process.env.RESEND_API_URL ?? "https://api.resend.com"}/emails`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject, text, html, reply_to: replyTo ?? undefined }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Resend ${res.status}: ${body.message ?? "send failed"}`);
    return String(body.id ?? "");
  }
  const res = await fetch("https://api.postmarkapp.com/email", {
    method: "POST",
    headers: { "X-Postmark-Server-Token": process.env.POSTMARK_SERVER_TOKEN!, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ From: from, To: to, Subject: subject, TextBody: text, HtmlBody: html, ReplyTo: replyTo ?? undefined, MessageStream: "outbound" }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Postmark ${res.status}: ${body.Message ?? "send failed"}`);
  return String(body.MessageID ?? "");
}

async function sendSms(to: string, text: string): Promise<string> {
  const sid = process.env.TWILIO_ACCOUNT_SID!;
  const res = await fetch(`${process.env.TWILIO_API_URL ?? "https://api.twilio.com"}/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: {
      Authorization: "Basic " + Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64"),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ To: to, From: process.env.TWILIO_FROM_NUMBER!, Body: text }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Twilio ${res.status}: ${body.message ?? "send failed"}`);
  return String(body.sid ?? "");
}

// ---------------------------------------------------------------------------
// Enqueue: turn an automation + inspection into one message per recipient.
// ---------------------------------------------------------------------------

const ROLE_FOR_RECIPIENT: Record<string, string> = { client: "client", buyer_agent: "buyer_agent", listing_agent: "listing_agent" };

const INSPECTION_FOR_MESSAGES = `
  id, company_id, scheduled_start, status, public_token, published_at,
  companies(name, timezone, email, phone, review_url),
  properties(street, unit, city, state_code, postal_code),
  inspection_contacts(role, contacts(id, first_name, last_name, email, phone, email_opt_in, sms_opt_in, portal_token)),
  inspection_inspectors(company_members(display_name, email, phone))
` as const;

async function loadInspection(db: DB, inspectionId: string) {
  const { data } = await db.from("inspections").select(INSPECTION_FOR_MESSAGES).eq("id", inspectionId).maybeSingle();
  return data;
}
type MsgInspection = NonNullable<Awaited<ReturnType<typeof loadInspection>>>;

function mergeValues(i: MsgInspection) {
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  const tz = i.companies?.timezone ?? "America/New_York";
  const client = i.inspection_contacts.find((c) => c.role === "client")?.contacts;
  const agent = i.inspection_contacts.find((c) => c.role === "buyer_agent")?.contacts;
  const inspector = i.inspection_inspectors[0]?.company_members;
  return {
    company_name: i.companies?.name,
    company_phone: i.companies?.phone,
    property_address: formatAddress(i.properties),
    inspection_date: formatDateTime(i.scheduled_start, tz),
    client_name: fullName(client),
    client_first_name: client?.first_name,
    agent_name: agent ? fullName(agent) : "",
    inspector_name: inspector?.display_name,
    client_portal_link: `${site}/r/${i.public_token}`,
    report_link: `${site}/r/${i.public_token}`,
    review_link: i.companies?.review_url ?? "",
  };
}

/** Queues the messages of every active automation with this trigger for one inspection. */
export async function enqueueForTrigger(db: DB, inspectionId: string, trigger: Trigger, sendAt = new Date(), occurrence = "") {
  const i = await loadInspection(db, inspectionId);
  if (!i) return 0;
  const { data: automations } = await db.from("automations").select("*, message_templates(*)")
    .eq("company_id", i.company_id).eq("trigger", trigger).eq("is_active", true);
  let queued = 0;
  for (const a of automations ?? []) queued += await enqueueAutomation(db, i, a, sendAt, occurrence);
  return queued;
}

async function enqueueAutomation(
  db: DB, i: MsgInspection,
  a: Tables<"automations"> & { message_templates: Tables<"message_templates"> | null },
  sendAt: Date,
  occurrence = "",
) {
  const tmpl = a.message_templates;
  if (!tmpl) return 0;
  const values = mergeValues(i);
  // A review request with no review link set up would be an empty ask: skip it.
  if (/\{\{\s*review_link\s*\}\}/.test(`${tmpl.subject ?? ""} ${tmpl.body}`) && !values.review_link) return 0;
  const rows: Database["public"]["Tables"]["messages"]["Insert"][] = [];

  for (const r of a.recipients) {
    if (r === "inspector") {
      const m = i.inspection_inspectors[0]?.company_members;
      const to = tmpl.channel === "sms" ? m?.phone : m?.email;
      if (to) rows.push({ company_id: i.company_id, inspection_id: i.id, automation_id: a.id, channel: tmpl.channel, to_address: to,
        subject: tmpl.subject ? renderMergeFields(tmpl.subject, values) : null, body: renderMergeFields(tmpl.body, values), send_at: sendAt.toISOString(), occurrence });
      continue;
    }
    const role = ROLE_FOR_RECIPIENT[r];
    for (const ic of i.inspection_contacts.filter((c) => c.role === role)) {
      const c = ic.contacts;
      if (!c) continue;
      const to = tmpl.channel === "sms" ? (c.sms_opt_in ? c.phone : null) : (c.email_opt_in ? c.email : null);
      if (!to) continue;
      // Agents get their own portal link, never the client's private page (agreement, payment, report).
      const agentLink = role !== "client" ? (c.portal_token ? `${process.env.NEXT_PUBLIC_SITE_URL ?? ""}/a/${c.portal_token}` : "") : null;
      const personal = agentLink === null
        ? { ...values, recipient_first_name: c.first_name }
        : { ...values, recipient_first_name: c.first_name, client_portal_link: agentLink, report_link: agentLink, agent_portal_link: agentLink };
      rows.push({ company_id: i.company_id, inspection_id: i.id, contact_id: c.id, automation_id: a.id, channel: tmpl.channel, to_address: to,
        subject: tmpl.subject ? renderMergeFields(tmpl.subject, personal) : null, body: renderMergeFields(tmpl.body, personal), send_at: sendAt.toISOString(), occurrence });
    }
  }
  if (!rows.length) return 0;
  // The unique index on (automation_id, inspection_id, to_address) makes this idempotent.
  const { data } = await db.from("messages").upsert(rows, { onConflict: "automation_id,inspection_id,to_address,occurrence", ignoreDuplicates: true }).select("id");
  return data?.length ?? 0;
}

// ---------------------------------------------------------------------------
// Scheduler: queue time-based automations, then send what is due.
// Run every 15 minutes from /api/cron/messages.
// ---------------------------------------------------------------------------

const TIME_TRIGGERS: Trigger[] = ["before_inspection", "after_inspection", "unsigned", "unpaid"];

export async function scheduleTimeBased(db: DB, now = new Date()) {
  const { data: automations } = await db.from("automations").select("*, message_templates(*)").eq("is_active", true).in("trigger", TIME_TRIGGERS);
  let queued = 0;
  for (const a of automations ?? []) {
    // Fire when scheduled_start + offset is in the last 6 hours (catches missed runs, never re-sends thanks to the unique index).
    const windowEnd = new Date(now.getTime() - a.offset_minutes * 60_000);
    const windowStart = new Date(windowEnd.getTime() - 6 * 3_600_000);
    const { data: candidates } = await db.from("inspections").select("id, status, scheduled_start")
      .eq("company_id", a.company_id).in("status", ["confirmed", "in_progress", "completed", "published"])
      .gte("scheduled_start", windowStart.toISOString()).lt("scheduled_start", windowEnd.toISOString());
    for (const c of candidates ?? []) {
      if (a.trigger === "unsigned" || a.trigger === "unpaid") {
        const { data: rel } = await db.rpc("inspection_release_status", { iid: c.id }).maybeSingle();
        if (a.trigger === "unsigned" && rel?.agreement_signed) continue;
        if (a.trigger === "unpaid" && rel?.paid) continue;
      }
      const i = await loadInspection(db, c.id);
      if (i) queued += await enqueueAutomation(db, i, a, now, c.scheduled_start ?? "");
    }
  }
  return queued;
}

type Brand = { name: string; logo_path: string | null; brand_color: string | null; phone: string | null; website: string | null; email: string | null };

type MessageRow = Tables<"messages">;

/** Sends one queued message now. Returns what happened, for counting. */
async function sendOne(db: DB, m: MessageRow, brands = new Map<string, Brand | null>()): Promise<"sent" | "failed" | "skipped"> {
  const ready = m.channel === "email" ? emailConfigured() : smsConfigured();
  if (!ready) return "skipped";
  try {
    let providerId: string;
    if (m.channel === "email") {
      if (!brands.has(m.company_id)) {
        const { data } = await db.from("companies").select("name, logo_path, brand_color, phone, website, email").eq("id", m.company_id).maybeSingle();
        brands.set(m.company_id, data);
      }
      const b = brands.get(m.company_id);
      // Replies go to the company's own inbox unless a platform-wide reply-to is set.
      providerId = await sendEmail(m.to_address, m.subject ?? "", m.body, process.env.EMAIL_REPLY_TO ?? b?.email, b ? brandedEmailHtml(m.body, b) : undefined);
    } else {
      providerId = await sendSms(m.to_address, m.body);
    }
    await db.from("messages").update({ status: "sent", sent_at: new Date().toISOString(), provider_id: providerId, error: null }).eq("id", m.id);
    return "sent";
  } catch (e) {
    await db.from("messages").update({ status: "failed", error: e instanceof Error ? e.message.slice(0, 500) : "send failed" }).eq("id", m.id);
    return "failed";
  }
}

export async function sendDue(db: DB, now = new Date(), limit = 100) {
  const { data: due } = await db.from("messages").select("*").eq("status", "queued").lte("send_at", now.toISOString()).order("send_at").limit(limit);
  const result = { sent: 0, failed: 0, skipped: 0 };
  const brands = new Map<string, Brand | null>();
  for (const m of due ?? []) {
    // Don't send stale reminders if sending was off for a while.
    if (now.getTime() - new Date(m.send_at).getTime() > 24 * 3_600_000) {
      await db.from("messages").update({ status: "cancelled", error: "Too old to send" }).eq("id", m.id);
      result.skipped++;
      continue;
    }
    const r = await sendOne(db, m, brands);
    result[r]++;
  }
  return result;
}

/** Queue and try to send the "booked" messages right away (called after a booking). */
export async function notifyBooked(inspectionId: string) {
  const db = createAdminClient();
  await enqueueForTrigger(db, inspectionId, "booked");
  await sendDue(db);
}

/** Queue and try to send the "rescheduled" messages for the inspection's new time. */
export async function notifyRescheduled(inspectionId: string) {
  const db = createAdminClient();
  const { data } = await db.from("inspections").select("scheduled_start").eq("id", inspectionId).maybeSingle();
  if (!data?.scheduled_start) return;
  await enqueueForTrigger(db, inspectionId, "rescheduled", new Date(), data.scheduled_start);
  await sendDue(db);
}

// ---------------------------------------------------------------------------
// One-off messages from the office, and texts that come back.
// ---------------------------------------------------------------------------

/** Merge-field values for a job, for previews and one-off messages. */
export async function messageValues(db: DB, inspectionId: string) {
  const i = await loadInspection(db, inspectionId);
  return i ? mergeValues(i) : null;
}

export type ManualMessage = {
  companyId: string; inspectionId?: string | null; contactId?: string | null;
  channel: "email" | "sms"; to: string; subject?: string | null; body: string; sentBy: string;
};

/** Sends a message written by the office right away. Merge fields are filled from the job, if there is one. */
export async function sendManual(db: DB, m: ManualMessage): Promise<{ status: "sent" | "failed" | "skipped"; error?: string | null }> {
  const values = m.inspectionId ? await messageValues(db, m.inspectionId) : null;
  const fill = (t: string) => values ? renderMergeFields(t, values) : t;
  const { data: row, error } = await db.from("messages").insert({
    company_id: m.companyId, inspection_id: m.inspectionId ?? null, contact_id: m.contactId ?? null, channel: m.channel,
    to_address: m.to.trim(), subject: m.channel === "email" ? fill(m.subject ?? "") || null : null, body: fill(m.body),
    sent_by: m.sentBy, occurrence: `manual:${crypto.randomUUID()}`,
  }).select("*").single();
  if (error || !row) return { status: "failed", error: error?.message ?? "Could not save the message." };
  const status = await sendOne(db, row);
  const { data: after } = await db.from("messages").select("error").eq("id", row.id).maybeSingle();
  return { status, error: after?.error ?? null };
}

export const phoneKey = (p: string | null | undefined) => (p ?? "").replace(/\D/g, "").slice(-10);

/**
 * Stores a text a client or agent sent to the company's number. It goes to the company that last
 * texted that number (and that job), or else to a contact with that phone.
 */
export async function receiveSms(db: DB, sms: { from: string; to: string; body: string; sid: string }) {
  const key = phoneKey(sms.from);
  if (key.length < 10) return null;
  const { data: last } = await db.from("messages").select("company_id, inspection_id, contact_id, to_address")
    .eq("channel", "sms").eq("direction", "outbound").like("to_address", `%${key.slice(-4)}`)
    .order("created_at", { ascending: false }).limit(20);
  const hit = (last ?? []).find((x) => phoneKey(x.to_address) === key);
  const inspectionId = hit?.inspection_id ?? null;
  let companyId = hit?.company_id ?? null, contactId = hit?.contact_id ?? null;
  if (!companyId) {
    const { data: cs } = await db.from("contacts").select("id, company_id, phone").like("phone", `%${key.slice(-4)}`).limit(50);
    const c = (cs ?? []).find((x) => phoneKey(x.phone) === key);
    if (!c) return null;
    companyId = c.company_id; contactId = c.id;
  }
  if (!contactId) {
    const { data: cs } = await db.from("contacts").select("id, phone").eq("company_id", companyId).like("phone", `%${key.slice(-4)}`).limit(50);
    contactId = (cs ?? []).find((x) => phoneKey(x.phone) === key)?.id ?? null;
  }
  const { data } = await db.from("messages").insert({
    company_id: companyId, inspection_id: inspectionId, contact_id: contactId, channel: "sms", direction: "inbound",
    from_address: sms.from, to_address: sms.to, body: sms.body.slice(0, 2000), status: "received", provider_id: sms.sid,
    sent_at: new Date().toISOString(), occurrence: `in:${sms.sid}`,
  }).select("id").single();
  // A STOP reply opts the contact out of texts.
  if (contactId && /^\s*(stop|unsubscribe|cancel|end|quit)\s*$/i.test(sms.body)) {
    await db.from("contacts").update({ sms_opt_in: false }).eq("id", contactId);
  }
  return data?.id ?? null;
}
