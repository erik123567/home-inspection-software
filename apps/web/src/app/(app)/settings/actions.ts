"use server";
import { revalidatePath } from "next/cache";
import { getContext, requireOffice } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { int, str } from "@/lib/format";
import { parseServiceZips, zonedToUtc } from "@his/shared";

export async function saveCompany(form: FormData) {
  const { supabase, company } = await requireOffice();
  await supabase.from("companies").update({
    name: String(form.get("name") ?? company.name).trim() || company.name,
    email: str(form.get("email")), phone: str(form.get("phone")), website: str(form.get("website")),
    address: str(form.get("address")), license_number: str(form.get("license_number")),
    state_code: (str(form.get("state_code")) ?? "MD").toUpperCase().slice(0, 2),
    timezone: str(form.get("timezone")) ?? company.timezone,
    booking_enabled: form.get("booking_enabled") === "on",
    booking_lead_hours: int(form.get("booking_lead_hours")) ?? 24,
    booking_slot_minutes: int(form.get("booking_slot_minutes")) ?? 30,
    default_buffer_minutes: int(form.get("default_buffer_minutes")) ?? 30,
    require_signed_agreement: form.get("require_signed_agreement") === "on",
    require_payment: form.get("require_payment") === "on",
    ai_matching: form.get("ai_matching") === "on",
    report_qa: form.get("report_qa") === "on",
    service_zips: parseServiceZips(String(form.get("service_zips") ?? "")),
    review_url: (() => { const u = str(form.get("review_url")); return u && /^https:\/\/\S+$/.test(u) ? u : null; })(),
  }).eq("id", company.id);
  revalidatePath("/", "layout");
}

const DAYS = [0, 1, 2, 3, 4, 5, 6];

export async function saveMember(form: FormData) {
  const { supabase, company, member: me } = await getContext();
  const memberId = String(form.get("member_id"));
  const isOwner = me.role === "owner";
  if (!isOwner && memberId !== me.id) return;

  const patch: { display_name?: string; phone?: string | null; license_number?: string | null; color?: string; role?: "owner" | "office" | "inspector"; pay_type?: string; pay_value?: number } = {
    display_name: String(form.get("display_name") ?? "").trim() || undefined,
    phone: str(form.get("phone")), license_number: str(form.get("license_number")),
    color: str(form.get("color")) ?? undefined,
  };
  const role = String(form.get("role") ?? "");
  if (isOwner && memberId !== me.id && ["owner", "office", "inspector"].includes(role)) patch.role = role as "inspector";
  const payType = String(form.get("pay_type") ?? "");
  if (isOwner && ["none", "percent", "flat"].includes(payType)) {
    const v = Number(String(form.get("pay_value") ?? "0").replace(/[$,%\s]/g, ""));
    patch.pay_type = payType;
    patch.pay_value = Number.isFinite(v) && v >= 0 ? Math.min(v, payType === "percent" ? 100 : 100000) : 0;
  }
  if (isOwner) await supabase.from("company_members").update(patch).eq("id", memberId);

  // Working hours (owner/office can edit anyone's; RLS enforces)
  const rows = DAYS.flatMap((d) => {
    if (form.get(`day_${d}`) !== "on") return [];
    const start = str(form.get(`start_${d}`)) ?? "08:00";
    const end = str(form.get(`end_${d}`)) ?? "17:00";
    return end > start ? [{ company_id: company.id, member_id: memberId, weekday: d, start_time: start, end_time: end, max_inspections: int(form.get("max_per_day")) }] : [];
  });
  await supabase.from("availability_rules").delete().eq("member_id", memberId);
  if (rows.length) await supabase.from("availability_rules").insert(rows);
  revalidatePath("/settings");
}

export async function addTimeOff(form: FormData) {
  const { supabase, company } = await getContext();
  const from = str(form.get("from"));
  const to = str(form.get("to")) ?? from;
  if (!from || !to) return;
  const starts = zonedToUtc(from, "00:00", company.timezone);
  const endDay = new Date(zonedToUtc(to, "00:00", company.timezone).getTime() + 86_400_000);
  await supabase.from("time_off").insert({ company_id: company.id, member_id: String(form.get("member_id")),
    starts_at: starts.toISOString(), ends_at: endDay.toISOString(), reason: str(form.get("reason")) });
  revalidatePath("/settings");
}

export async function deleteTimeOff(form: FormData) {
  const { supabase } = await getContext();
  await supabase.from("time_off").delete().eq("id", String(form.get("id")));
  revalidatePath("/settings");
}

export async function inviteMember(_: { error?: string; message?: string }, form: FormData): Promise<{ error?: string; message?: string }> {
  const { company, member } = await getContext();
  if (member.role !== "owner") return { error: "Only the owner can add team members." };
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const name = String(form.get("display_name") ?? "").trim();
  const role = ["office", "inspector"].includes(String(form.get("role"))) ? (String(form.get("role")) as "inspector") : "inspector";
  if (!email || !name) return { error: "Enter a name and email." };

  const admin = createAdminClient();
  // Invite (or find) the user, then add them to this company.
  let userId: string | undefined;
  const invite = await admin.auth.admin.inviteUserByEmail(email, { redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/confirm` });
  userId = invite.data.user?.id;
  if (!userId) {
    const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
    userId = data.users.find((u) => u.email?.toLowerCase() === email)?.id;
  }
  if (!userId) return { error: invite.error?.message ?? "Could not invite that email." };

  const { data: m, error } = await admin.from("company_members")
    .insert({ company_id: company.id, user_id: userId, role, display_name: name, email })
    .select("id").single();
  if (error) return { error: error.code === "23505" ? "That person is already on your team." : error.message };
  if (role === "inspector") {
    await admin.from("availability_rules").insert([1, 2, 3, 4, 5].map((d) => ({ company_id: company.id, member_id: m.id, weekday: d, start_time: "08:00", end_time: "17:00" })));
  }
  revalidatePath("/settings");
  return { message: `Invited ${email}. They'll get an email to set a password.` };
}

const LOGO_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/svg+xml": "svg" };

/** Logo upload and accent color. Returns a message for the form. */
export async function saveBranding(_prev: { message?: string; error?: string } | undefined, form: FormData) {
  const { company } = await requireOffice();
  const admin = createAdminClient();
  const color = str(form.get("brand_color"));
  const patch: { brand_color: string | null; logo_path?: string | null } = { brand_color: color && /^#[0-9a-f]{6}$/i.test(color) ? color : null };
  const file = form.get("logo");
  const old = company.logo_path;
  if (form.get("remove_logo") === "on") {
    patch.logo_path = null;
  } else if (file instanceof File && file.size > 0) {
    const ext = LOGO_TYPES[file.type];
    if (!ext) return { error: "Use a PNG, JPG, WebP or SVG file." };
    if (file.size > 2 * 1024 * 1024) return { error: "The logo must be under 2 MB." };
    const path = `${company.id}/logo-${Date.now()}.${ext}`;
    const { error } = await admin.storage.from("company-assets").upload(path, await file.arrayBuffer(), { contentType: file.type, upsert: false });
    if (error) return { error: `Upload failed: ${error.message}` };
    patch.logo_path = path;
  }
  const { error } = await admin.from("companies").update(patch).eq("id", company.id);
  if (error) return { error: error.message };
  if (patch.logo_path !== undefined && old && old !== patch.logo_path) await admin.storage.from("company-assets").remove([old]);
  revalidatePath("/", "layout");
  return { message: "Saved" };
}
