"use server";
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyBooked } from "@/lib/messaging";
import { createOrder, loadBusy, priceOrder, type PropertyInput } from "@/lib/orders";
import { inServiceArea, localDate, normalizeCode, openSlots, promoDiscount, promoLabel, promoProblem, zonedToUtc, type Promo, type Quote } from "@his/shared";

// Public, unauthenticated actions for the online booking page. They use the service-role
// client, so every input is validated here and only the booking company's public data is returned.

type PublicCompany = { id: string; service_zips: string[]; phone: string | null; timezone: string; booking_lead_hours: number; booking_slot_minutes: number; default_buffer_minutes: number; name: string };

async function bookableCompany(slug: string): Promise<PublicCompany | null> {
  const db = createAdminClient();
  const { data } = await db.from("companies")
    .select("id, name, phone, service_zips, timezone, booking_enabled, booking_lead_hours, booking_slot_minutes, default_buffer_minutes")
    .eq("slug", slug).maybeSingle();
  return data && data.booking_enabled ? data : null;
}

async function onlineServiceIds(companyId: string, ids: string[]) {
  const db = createAdminClient();
  const { data } = await db.from("services").select("id").eq("company_id", companyId).eq("is_active", true).eq("show_online", true).in("id", ids.slice(0, 20));
  const ok = new Set((data ?? []).map((s) => s.id));
  return ids.filter((id) => ok.has(id));
}

const outsideArea = (c: { phone: string | null }) =>
  `We don't book that ZIP code online.${c.phone ? ` Please call ${c.phone} and we'll see if we can help.` : ""}`;

/** Whether online booking covers this ZIP code (checked again when booking). */
export async function checkServiceArea(slug: string, zip: string): Promise<string | null> {
  const company = await bookableCompany(slug);
  if (!company) return null;
  return /^\d{5}/.test(zip.trim()) && !inServiceArea(company.service_zips, zip) ? outsideArea(company) : null;
}

export type PublicProperty = Pick<PropertyInput, "square_feet" | "year_built" | "foundation">;

export async function getQuote(slug: string, serviceIds: string[], property: PublicProperty): Promise<Quote | null> {
  const company = await bookableCompany(slug);
  if (!company) return null;
  const ids = await onlineServiceIds(company.id, serviceIds);
  return priceOrder(createAdminClient(), company.id, ids, property);
}

export async function getSlots(slug: string, date: string, durationMinutes: number): Promise<{ start: string }[]> {
  const company = await bookableCompany(slug);
  if (!company || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
  const db = createAdminClient();
  const { data: hours } = await db.from("availability_rules")
    .select("member_id, weekday, start_time, end_time, max_inspections, company_members!inner(is_active, role)")
    .eq("company_id", company.id).eq("company_members.is_active", true).neq("company_members.role", "office");
  const dayStart = zonedToUtc(date, "00:00", company.timezone);
  const busy = await loadBusy(db, company.id, dayStart, new Date(dayStart.getTime() + 86_400_000));
  const slots = openSlots(
    (hours ?? []).map((h) => ({ memberId: h.member_id, weekday: h.weekday, startTime: h.start_time, endTime: h.end_time, maxInspections: h.max_inspections })),
    busy,
    { date, timeZone: company.timezone, durationMinutes: Math.max(60, Math.min(durationMinutes, 600)), slotMinutes: company.booking_slot_minutes,
      bufferMinutes: company.default_buffer_minutes, leadHours: company.booking_lead_hours },
  );
  return slots.map((s) => ({ start: s.start.toISOString() }));
}

async function findPromo(companyId: string, timeZone: string, code: string): Promise<{ promo: Promo & { code: string } | null; problem: string | null }> {
  const c = normalizeCode(code);
  if (!/^[A-Z0-9_-]{2,30}$/.test(c)) return { promo: null, problem: "That code isn't valid." };
  const { data } = await createAdminClient().from("promo_codes").select("code, kind, value, is_active, expires_on, max_uses, uses")
    .eq("company_id", companyId).eq("code", c).maybeSingle();
  const promo = data ? { ...data, kind: data.kind as Promo["kind"] } : null;
  return { promo, problem: promoProblem(promo, localDate(new Date(), timeZone)) };
}

/** Checks a promo code against the current quote. */
export async function checkPromo(slug: string, code: string, subtotalCents: number): Promise<{ error?: string; discountCents?: number; label?: string; code?: string; kind?: Promo["kind"]; value?: number }> {
  const company = await bookableCompany(slug);
  if (!company) return { error: "Online booking is not available." };
  const { promo, problem } = await findPromo(company.id, company.timezone, code);
  if (problem || !promo) return { error: problem ?? "That code isn't valid." };
  return { discountCents: promoDiscount(promo, Math.max(0, subtotalCents)), label: promoLabel(promo), code: promo.code, kind: promo.kind, value: promo.value };
}

/** The agent behind a portal link, to fill in the booking form. Only name and contact details. */
export async function agentForBooking(slug: string, token: string) {
  const company = await bookableCompany(slug);
  if (!company || !/^[a-f0-9]{36}$/.test(token)) return null;
  const { data } = await createAdminClient().from("contacts").select("first_name, last_name, email, phone")
    .eq("company_id", company.id).eq("portal_token", token).eq("type", "agent").maybeSingle();
  return data ? { first_name: data.first_name, last_name: data.last_name, email: data.email ?? "", phone: data.phone ?? "" } : null;
}

export type BookingRequest = {
  slug: string;
  serviceIds: string[];
  property: PropertyInput;
  start: string;
  bookedBy: "client" | "agent";
  client: { first_name: string; last_name: string; email: string; phone: string };
  agent?: { first_name: string; last_name: string; email: string; phone: string } | null;
  notes?: string;
  promoCode?: string;
  agentToken?: string;
  website?: string; // honeypot
};

export async function submitBooking(req: BookingRequest): Promise<{ error?: string; token?: string }> {
  if (req.website) return { error: "Something went wrong." }; // bot
  const company = await bookableCompany(req.slug);
  if (!company) return { error: "Online booking is not available." };
  const ids = await onlineServiceIds(company.id, req.serviceIds);
  if (!ids.length) return { error: "Choose a service." };
  const p = req.property;
  if (!p.street?.trim() || !p.city?.trim() || !p.postal_code?.trim()) return { error: "Enter the full property address." };
  if (!inServiceArea(company.service_zips, p.postal_code)) return { error: outsideArea(company) };
  const email = req.client.email.trim();
  if (!req.client.first_name.trim() || !/^\S+@\S+\.\S+$/.test(email)) return { error: "Enter the client's name and a valid email." };

  const db = createAdminClient();
  const q = await priceOrder(db, company.id, ids, p);
  const start = new Date(req.start);
  if (Number.isNaN(start.getTime())) return { error: "Pick a time." };

  // Re-check the slot is still open and pick the inspector server-side.
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: company.timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(start);
  const { data: hours } = await db.from("availability_rules")
    .select("member_id, weekday, start_time, end_time, max_inspections, company_members!inner(is_active, role)")
    .eq("company_id", company.id).eq("company_members.is_active", true).neq("company_members.role", "office");
  const dayStart = zonedToUtc(date, "00:00", company.timezone);
  const busy = await loadBusy(db, company.id, dayStart, new Date(dayStart.getTime() + 86_400_000));
  const slot = openSlots(
    (hours ?? []).map((h) => ({ memberId: h.member_id, weekday: h.weekday, startTime: h.start_time, endTime: h.end_time, maxInspections: h.max_inspections })),
    busy,
    { date, timeZone: company.timezone, durationMinutes: Math.max(60, q.durationMinutes), slotMinutes: company.booking_slot_minutes,
      bufferMinutes: company.default_buffer_minutes, leadHours: company.booking_lead_hours },
  ).find((s) => s.start.getTime() === start.getTime());
  if (!slot) return { error: "That time was just taken. Please pick another." };

  // Price the promo on the server's quote, and count the use atomically.
  let discountCents = 0;
  let promoCode: string | null = null;
  if (req.promoCode?.trim()) {
    const { promo, problem } = await findPromo(company.id, company.timezone, req.promoCode);
    if (problem || !promo) return { error: problem ?? "That code isn't valid." };
    const { data: ok } = await db.rpc("redeem_promo", { p_company: company.id, p_code: promo.code });
    if (!ok) return { error: "That code has been used up." };
    discountCents = promoDiscount(promo, q.subtotalCents);
    promoCode = promo.code;
  }
  // A booking from an agent's portal link is tied to that agent's existing contact.
  let agentId: string | null = null;
  if (req.agentToken && /^[a-f0-9]{36}$/.test(req.agentToken)) {
    const { data } = await db.from("contacts").select("id").eq("company_id", company.id).eq("portal_token", req.agentToken).eq("type", "agent").maybeSingle();
    agentId = data?.id ?? null;
  }

  try {
    const { id, publicToken } = await createOrder(db, {
      companyId: company.id,
      property: { ...p, state_code: (p.state_code || "MD").toUpperCase().slice(0, 2) },
      serviceIds: ids,
      client: { first_name: req.client.first_name.trim(), last_name: req.client.last_name.trim(), email, phone: req.client.phone.trim() || null },
      buyerAgent: agentId ? { id: agentId, first_name: req.agent?.first_name ?? "", last_name: req.agent?.last_name ?? "" }
        : req.agent && (req.agent.first_name || req.agent.email)
        ? { first_name: req.agent.first_name.trim(), last_name: req.agent.last_name.trim(), email: req.agent.email.trim() || null, phone: req.agent.phone.trim() || null }
        : null,
      start,
      memberId: slot.memberIds[0] ?? null,
      status: "confirmed",
      source: req.bookedBy === "agent" ? "agent" : "online",
      accessNotes: req.notes?.slice(0, 2000) || null,
      actorLabel: req.bookedBy === "agent" ? "Agent (online booking)" : "Client (online booking)",
      discountCents,
    });
    if (promoCode) await db.from("inspections").update({ promo_code: promoCode }).eq("id", id);
    after(() => notifyBooked(id));
    return { token: publicToken };
  } catch {
    return { error: "We couldn't save your booking. Please call us." };
  }
}
