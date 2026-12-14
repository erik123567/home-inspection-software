import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@his/db";
import { aiConfigured } from "@/lib/ai/match";
import { reviseComment } from "@/lib/ai/revise";

// The phone sends the comment as it is on the device (it may not have synced yet) plus the
// dictated instruction, and gets the rewritten comment back to save locally.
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
  const b = await request.json().catch(() => null) as { title?: unknown; body?: unknown; severity?: unknown; location?: unknown; instruction?: unknown; item?: unknown } | null;
  const s = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");
  const instruction = s(b?.instruction, 1000).trim();
  if (!b || !instruction) return NextResponse.json({ error: "Say or type what to change." }, { status: 400 });
  try {
    const revised = await reviseComment({ title: s(b.title, 200), body: s(b.body, 10000), severity: s(b.severity, 20) || "info", location: s(b.location, 120) || null }, instruction, s(b.item, 200));
    return NextResponse.json({ revised });
  } catch (e) {
    console.error("revise", e);
    return NextResponse.json({ error: "Couldn't make that change right now." }, { status: 502 });
  }
}
