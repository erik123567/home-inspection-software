import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { processVoiceNotes } from "@/lib/ai/voice-notes";
import { processCaptureSessions } from "@/lib/ai/capture";

// Catches any voice notes the on-demand route missed (phone went offline mid-upload, etc.).
export const maxDuration = 300;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const db = createAdminClient();
  const voiceNotes = await processVoiceNotes(db, { limit: 25 });
  const sessions = await processCaptureSessions(db, { limit: 3 });
  return NextResponse.json({ voiceNotes, sessions });
}
