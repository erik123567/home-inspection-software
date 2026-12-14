import { NextResponse, after, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@his/db";
import { createAdminClient } from "@/lib/supabase/admin";
import { enqueueForTrigger, sendDue } from "@/lib/messaging";

// Publish from the mobile app. Authenticated with the user's Supabase access token, so
// publish_report() runs under that user's row-level security, same as on the web.
export async function POST(request: NextRequest) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { reportId?: string; inspectionId?: string };
  if (!body.reportId || !body.inspectionId) return NextResponse.json({ error: "Missing report" }, { status: 400 });

  const supabase = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: report } = await supabase.from("reports").select("id, inspection_id").eq("id", body.reportId).maybeSingle();
  if (!report || report.inspection_id !== body.inspectionId) return NextResponse.json({ error: "Report not found" }, { status: 404 });
  const { data: version, error } = await supabase.rpc("publish_report", { p_report_id: report.id });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  if (version === 1) {
    after(async () => {
      const db = createAdminClient();
      await enqueueForTrigger(db, report.inspection_id, "published");
      await sendDue(db);
    });
  }
  return NextResponse.json({ version });
}
