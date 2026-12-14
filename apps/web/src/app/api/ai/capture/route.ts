import { NextResponse, after, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@his/db";
import { createAdminClient } from "@/lib/supabase/admin";
import { aiConfigured } from "@/lib/ai/match";
import { processCaptureSessions } from "@/lib/ai/capture";

export const maxDuration = 300;

// The phone calls this when the inspector finishes a hands-free or rapid-fire session (and again
// once its recordings have uploaded). The cron job picks up anything this misses.
export async function POST(request: NextRequest) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const supabase = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: user } = await supabase.auth.getUser(token);
  if (!user.user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const body = await request.json().catch(() => null) as { sessionId?: unknown } | null;
  const sessionId = typeof body?.sessionId === "string" ? body.sessionId : null;
  if (!sessionId) return NextResponse.json({ error: "Send sessionId" }, { status: 400 });
  // RLS: only sessions on inspections this user can see.
  const { data: session } = await supabase.from("capture_sessions").select("id, status").eq("id", sessionId).maybeSingle();
  if (!session) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!aiConfigured()) return NextResponse.json({ queued: false, reason: "AI is not set up on the server" });
  after(() => processCaptureSessions(createAdminClient(), { sessionIds: [sessionId], limit: 1 }).catch((e) => console.error("capture", e)));
  return NextResponse.json({ queued: true, status: session.status }, { status: 202 });
}
