import { createHmac, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { receiveSms } from "@/lib/messaging";

// Twilio "A message comes in" webhook. Point the number's messaging webhook at
// {NEXT_PUBLIC_SITE_URL}/api/public/twilio/sms (HTTP POST).

function validSignature(url: string, params: URLSearchParams, signature: string | null) {
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!token || !signature) return false;
  const data = url + [...params.keys()].sort().map((k) => k + params.get(k)).join("");
  const expected = createHmac("sha1", token).update(data).digest("base64");
  const a = Buffer.from(expected), b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  const params = new URLSearchParams(await req.text());
  // Twilio signs the public URL it called, which behind a proxy isn't req.url.
  const url = `${process.env.NEXT_PUBLIC_SITE_URL ?? new URL(req.url).origin}/api/public/twilio/sms`;
  if (!validSignature(url, params, req.headers.get("x-twilio-signature"))) return new Response("Forbidden", { status: 403 });
  await receiveSms(createAdminClient(), {
    from: params.get("From") ?? "", to: params.get("To") ?? "", body: params.get("Body") ?? "", sid: params.get("MessageSid") ?? "",
  });
  // Empty TwiML: no automatic reply.
  return new Response("<Response></Response>", { headers: { "content-type": "text/xml" } });
}
