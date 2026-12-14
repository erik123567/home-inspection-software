"use server";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createCheckoutForToken } from "@/lib/payments";

export async function signAgreement(_: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const token = String(form.get("token") ?? "");
  const agreementId = String(form.get("agreement_id") ?? "");
  const typed = String(form.get("typed_signature") ?? "").trim();
  const signature = String(form.get("signature_image") ?? "");
  if (form.get("agree") !== "on") return { error: "Please check the box to agree." };
  if (typed.length < 3) return { error: "Type your full name to sign." };
  if (signature && (!signature.startsWith("data:image/png;base64,") || signature.length > 400_000)) return { error: "Signature image is invalid." };

  const db = createAdminClient();
  const { data: insp } = await db.from("inspections").select("id, company_id, inspection_contacts(role, contacts(id, email, first_name, last_name))").eq("public_token", token).maybeSingle();
  if (!insp) return { error: "This link is no longer valid." };
  const { data: agreement } = await db.from("agreements").select("*").eq("id", agreementId).eq("inspection_id", insp.id).maybeSingle();
  if (!agreement) return { error: "Agreement not found." };
  if (agreement.signed_at) return {};

  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || null;
  const client = insp.inspection_contacts.find((c) => c.role === "client")?.contacts;
  const now = new Date().toISOString();

  const { error } = await db.from("signatures").insert({
    company_id: insp.company_id, agreement_id: agreement.id, contact_id: client?.id ?? null,
    signer_name: typed, signer_email: client?.email ?? null, typed_signature: typed,
    signature_image: signature || null, ip_address: ip, user_agent: h.get("user-agent")?.slice(0, 500) ?? null,
    body_sha256: agreement.body_sha256, signed_at: now,
  });
  if (error) return { error: "Could not save your signature. Please try again." };
  await db.from("agreements").update({ signed_at: now }).eq("id", agreement.id);
  await db.from("events").insert({ company_id: insp.company_id, inspection_id: insp.id, type: "agreement.signed", actor_label: `${typed} (client)`, data: { ip } });
  revalidatePath(`/r/${token}`);
  return {};
}

export async function payOnline(form: FormData) {
  const url = await createCheckoutForToken(String(form.get("token") ?? ""));
  if (url) redirect(url);
}
