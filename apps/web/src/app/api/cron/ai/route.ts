import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { processVoiceNotes } from "@/lib/ai/voice-notes";

// Catches any voice notes the on-demand route missed (phone went offline mid-upload, etc.).
export const maxDuration = 300;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return NextResponse.json(await processVoiceNotes(createAdminClient(), { limit: 25 }));
}
