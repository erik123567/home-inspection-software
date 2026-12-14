"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { notifyBooked } from "@/lib/messaging";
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

  await supabase.from("inspections").update({
    scheduled_start: start?.toISOString() ?? null, scheduled_end: end?.toISOString() ?? null,
  }).eq("id", id);

  await supabase.from("inspection_inspectors").delete().eq("inspection_id", id);
  if (memberId) await supabase.from("inspection_inspectors").insert({ company_id: company.id, inspection_id: id, member_id: memberId });
  await supabase.from("events").insert({ company_id: company.id, inspection_id: id, actor_user_id: userId, type: "inspection.rescheduled",
    data: { start: start?.toISOString() ?? null, member_id: memberId } });
  revalidatePath(`/inspections/${id}`);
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
