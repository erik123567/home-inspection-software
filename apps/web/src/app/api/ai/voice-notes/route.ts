import { NextResponse, after, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@his/db";
import { createAdminClient } from "@/lib/supabase/admin";
import { aiConfigured } from "@/lib/ai/match";
import { processVoiceNotes } from "@/lib/ai/voice-notes";

// The mobile app calls this right after a voice note's recording uploads, so suggestions
// show up within seconds instead of waiting for the cron job. Works only on the caller's companies.
export async function POST(request: NextRequest) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const supabase = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: user } = await supabase.auth.getUser(token);
  if (!user.user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!aiConfigured()) return NextResponse.json({ queued: false, reason: "AI is not set up on the server" });

  const { data: members } = await supabase.from("company_members").select("company_id").eq("user_id", user.user.id).eq("is_active", true);
  const companyIds = (members ?? []).map((m) => m.company_id);
  if (!companyIds.length) return NextResponse.json({ error: "No company" }, { status: 403 });

  after(() => processVoiceNotes(createAdminClient(), { companyIds, limit: 10 }).catch((e) => console.error("voice notes", e)));
  return NextResponse.json({ queued: true }, { status: 202 });
}
