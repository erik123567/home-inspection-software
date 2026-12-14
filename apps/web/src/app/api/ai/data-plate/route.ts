import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@his/db";
import { aiConfigured } from "@/lib/ai/match";
import { plateComment } from "@/lib/ai/plate-comment";

export const maxDuration = 60;

// The phone sends the data plate photo straight from the device (no need to wait for the upload)
// and gets back a comment to add to the item.
export async function POST(request: NextRequest) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const supabase = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: user } = await supabase.auth.getUser(token);
  if (!user.user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { count } = await supabase.from("company_members").select("id", { count: "exact", head: true }).eq("user_id", user.user.id).eq("is_active", true);
  if (!count) return NextResponse.json({ error: "No company" }, { status: 403 });
  if (!aiConfigured()) return NextResponse.json({ error: "AI isn't set up on the server yet." }, { status: 503 });
  const body = await request.json().catch(() => null) as { image?: unknown; mediaType?: unknown } | null;
  if (typeof body?.image !== "string" || typeof body.mediaType !== "string") return NextResponse.json({ error: "Send image and mediaType" }, { status: 400 });
  const result = await plateComment(body.image, body.mediaType);
  return NextResponse.json(result, { status: result.error ? 422 : 200 });
}
