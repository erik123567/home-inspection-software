import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { scheduleTimeBased, sendDue } from "@/lib/messaging";

// Runs every 15 minutes (see vercel.json). Protected by CRON_SECRET.
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const db = createAdminClient();
  const queued = await scheduleTimeBased(db);
  const sent = await sendDue(db);
  return NextResponse.json({ queued, ...sent });
}
