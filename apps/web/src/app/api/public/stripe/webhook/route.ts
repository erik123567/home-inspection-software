import { NextResponse, type NextRequest } from "next/server";
import { recordCheckoutSession, verifyWebhook } from "@/lib/payments";

// Stripe → us. Configure in Stripe: endpoint <site>/api/public/stripe/webhook,
// events checkout.session.completed and checkout.session.async_payment_succeeded.
export async function POST(request: NextRequest) {
  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "missing signature" }, { status: 400 });
  let event;
  try {
    event = await verifyWebhook(await request.text(), signature);
  } catch {
    return NextResponse.json({ error: "invalid signature" }, { status: 400 });
  }
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    await recordCheckoutSession(event.data.object);
  }
  return NextResponse.json({ received: true });
}
