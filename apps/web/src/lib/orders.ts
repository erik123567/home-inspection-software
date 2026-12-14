import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import type { Database, Tables, Enums } from "@his/db";
import { quote, renderMergeFields, formatCents, type PricingRuleInput, type Quote, type BusyInterval } from "@his/shared";
import { formatAddress, formatDateTime } from "./format";

type DB = SupabaseClient<Database>;

export type PropertyInput = {
  street: string;
  unit?: string | null;
  city: string;
  state_code: string;
  postal_code: string;
  square_feet?: number | null;
  year_built?: number | null;
  foundation?: Enums<"foundation_type"> | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
  occupied?: boolean | null;
};

export type PersonInput = {
  id?: string | null; // existing contact
  first_name: string;
  last_name: string;
  email?: string | null;
  phone?: string | null;
};

export type OrderInput = {
  companyId: string;
  property: PropertyInput;
  propertyId?: string | null;
  serviceIds: string[];
  client: PersonInput;
  buyerAgent?: PersonInput | null;
  listingAgent?: PersonInput | null;
  start: Date | null;
  memberId: string | null;
  status: Enums<"inspection_status">;
  source: Enums<"booking_source">;
  accessNotes?: string | null;
  internalNotes?: string | null;
  discountCents?: number;
  createdBy?: string | null;
  actorLabel?: string;
};

function toRule(r: Tables<"pricing_rules">): PricingRuleInput {
  return {
    id: r.id, name: r.name, serviceId: r.service_id, field: r.field as PricingRuleInput["field"],
    operator: r.operator as PricingRuleInput["operator"], valueNum: r.value_num, valueNum2: r.value_num2,
    valueText: r.value_text, adjustType: r.adjust_type as "flat" | "per_unit", adjustCents: r.adjust_cents,
    unitSize: r.unit_size, adjustMinutes: r.adjust_minutes, sortOrder: r.sort_order,
  };
}

/** Prices the selected services for a property using the company's current rules. */
export async function priceOrder(db: DB, companyId: string, serviceIds: string[], p: Partial<PropertyInput>): Promise<Quote> {
  if (!serviceIds.length) return { lines: [], subtotalCents: 0, durationMinutes: 0 };
  const [{ data: services }, { data: rules }] = await Promise.all([
    db.from("services").select("*").eq("company_id", companyId).in("id", serviceIds).eq("is_active", true),
    db.from("pricing_rules").select("*").eq("company_id", companyId),
  ]);
  const ordered = serviceIds.map((id) => services?.find((s) => s.id === id)).filter((s): s is Tables<"services"> => !!s);
  return quote(
    ordered.map((s) => ({ id: s.id, name: s.name, basePriceCents: s.base_price_cents, durationMinutes: s.duration_minutes })),
    (rules ?? []).map(toRule),
    { squareFeet: p.square_feet, yearBuilt: p.year_built, foundation: p.foundation },
  );
}

async function upsertContact(db: DB, companyId: string, type: Enums<"contact_type">, p: PersonInput): Promise<string | null> {
  if (p.id) return p.id;
  if (!p.first_name && !p.last_name && !p.email) return null;
  const email = p.email?.trim().toLowerCase() || null;
  if (email) {
    const { data: existing } = await db.from("contacts").select("id").eq("company_id", companyId).eq("type", type).ilike("email", email).limit(1).maybeSingle();
    if (existing) return existing.id;
  }
  const { data, error } = await db.from("contacts")
    .insert({ company_id: companyId, type, first_name: p.first_name, last_name: p.last_name, email, phone: p.phone || null })
    .select("id").single();
  if (error) throw error;
  return data.id;
}

/**
 * Creates the whole order in one go: property, contacts, inspection, services,
 * inspector assignment, invoice and the agreement to sign. Booking once creates
 * everything the inspection needs, so nothing is typed twice.
 */
export async function createOrder(db: DB, input: OrderInput): Promise<{ id: string; publicToken: string }> {
  const { companyId } = input;
  const { data: company } = await db.from("companies").select("*").eq("id", companyId).single();
  if (!company) throw new Error("Company not found");

  let propertyId = input.propertyId ?? null;
  if (!propertyId) {
    const { data, error } = await db.from("properties").insert({ company_id: companyId, ...input.property }).select("id").single();
    if (error) throw error;
    propertyId = data.id;
  }

  const q = await priceOrder(db, companyId, input.serviceIds, input.property);
  const end = input.start ? new Date(input.start.getTime() + Math.max(q.durationMinutes, 60) * 60_000) : null;

  const { data: insp, error } = await db.from("inspections").insert({
    company_id: companyId,
    property_id: propertyId,
    status: input.status,
    source: input.source,
    scheduled_start: input.start?.toISOString() ?? null,
    scheduled_end: end?.toISOString() ?? null,
    access_notes: input.accessNotes ?? null,
    internal_notes: input.internalNotes ?? null,
    subtotal_cents: q.subtotalCents,
    discount_cents: input.discountCents ?? 0,
    created_by: input.createdBy ?? null,
  }).select("id, public_token, total_cents").single();
  if (error) throw error;

  if (q.lines.length) {
    await db.from("inspection_services").insert(q.lines.map((l) => ({
      company_id: companyId, inspection_id: insp.id, service_id: l.serviceId, name: l.name,
      price_cents: l.priceCents, duration_minutes: l.durationMinutes,
    })));
  }

  const people: [Enums<"contact_type">, Enums<"inspection_contact_role">, PersonInput | null | undefined][] = [
    ["client", "client", input.client],
    ["agent", "buyer_agent", input.buyerAgent],
    ["agent", "listing_agent", input.listingAgent],
  ];
  for (const [type, role, person] of people) {
    if (!person) continue;
    const contactId = await upsertContact(db, companyId, type, person);
    if (contactId) await db.from("inspection_contacts").insert({ company_id: companyId, inspection_id: insp.id, contact_id: contactId, role });
  }

  if (input.memberId) {
    await db.from("inspection_inspectors").insert({ company_id: companyId, inspection_id: insp.id, member_id: input.memberId, is_lead: true });
  }

  // Invoice
  const { data: invoice } = await db.from("invoices").insert({
    company_id: companyId, inspection_id: insp.id, status: "open",
    subtotal_cents: q.subtotalCents, discount_cents: input.discountCents ?? 0, total_cents: insp.total_cents ?? 0,
  }).select("id").single();
  if (invoice && q.lines.length) {
    await db.from("invoice_lines").insert(q.lines.map((l, i) => ({
      company_id: companyId, invoice_id: invoice.id, description: l.name, unit_price_cents: l.priceCents, sort_order: i,
    })));
    if (input.discountCents) {
      await db.from("invoice_lines").insert({ company_id: companyId, invoice_id: invoice.id, description: "Discount", unit_price_cents: -input.discountCents, sort_order: 99 });
    }
  }

  // Agreement, rendered and frozen now so what the client signs never changes
  const { data: tmpl } = await db.from("agreement_templates").select("*").eq("company_id", companyId).eq("is_active", true)
    .order("is_default", { ascending: false }).limit(1).maybeSingle();
  if (tmpl) {
    const body = renderMergeFields(tmpl.body, {
      company_name: company.name,
      client_name: `${input.client.first_name} ${input.client.last_name}`.trim(),
      property_address: formatAddress({ ...input.property, unit: input.property.unit ?? null }),
      inspection_date: input.start ? formatDateTime(input.start.toISOString(), company.timezone) : "a date to be scheduled",
      fee: formatCents(insp.total_cents ?? 0),
    });
    await db.from("agreements").insert({
      company_id: companyId, inspection_id: insp.id, agreement_template_id: tmpl.id,
      rendered_body: body, body_sha256: createHash("sha256").update(body).digest("hex"),
    });
  }

  await db.from("events").insert({
    company_id: companyId, inspection_id: insp.id, actor_user_id: input.createdBy ?? null,
    actor_label: input.actorLabel ?? null, type: "inspection.created",
    data: { source: input.source, status: input.status, total_cents: insp.total_cents ?? 0 },
  });

  return { id: insp.id, publicToken: insp.public_token };
}

/** Existing jobs and time off for a day range, as busy intervals for the availability engine. */
export async function loadBusy(db: DB, companyId: string, from: Date, to: Date): Promise<BusyInterval[]> {
  const [{ data: jobs }, { data: off }] = await Promise.all([
    db.from("inspections")
      .select("scheduled_start, scheduled_end, status, inspection_inspectors(member_id)")
      .eq("company_id", companyId).neq("status", "cancelled")
      .lt("scheduled_start", to.toISOString()).gt("scheduled_end", from.toISOString()),
    db.from("time_off").select("member_id, starts_at, ends_at").eq("company_id", companyId)
      .lt("starts_at", to.toISOString()).gt("ends_at", from.toISOString()),
  ]);
  const busy: BusyInterval[] = [];
  for (const j of jobs ?? []) {
    if (!j.scheduled_start || !j.scheduled_end) continue;
    for (const a of j.inspection_inspectors) {
      busy.push({ memberId: a.member_id, start: new Date(j.scheduled_start), end: new Date(j.scheduled_end), isInspection: true });
    }
  }
  for (const t of off ?? []) busy.push({ memberId: t.member_id, start: new Date(t.starts_at), end: new Date(t.ends_at), isInspection: false });
  return busy;
}
