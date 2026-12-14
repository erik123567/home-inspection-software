import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "./supabase/admin";
import { createClient } from "./supabase/server";

const key = () => process.env.SUPABASE_SECRET_KEY ?? "dev";

/** Short-lived signature so the PDF renderer can load a report page without cookies. */
export function signRender(token: string, ttlSeconds = 120) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = createHmac("sha256", key()).update(`${token}.${exp}`).digest("hex");
  return `${exp}.${sig}`;
}
function verifyRender(token: string, value: string | undefined) {
  if (!value) return false;
  const [exp, sig] = value.split(".");
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  const expected = createHmac("sha256", key()).update(`${token}.${exp}`).digest("hex");
  return sig.length === expected.length && timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}

export type ReportAccess = { inspectionId: string; mode: "client" | "preview" } | { inspectionId: string | null; mode: "locked" };

/** The client sees a released report; signed-in company members (and the PDF renderer) can preview. */
export async function reportAccess(token: string, opts: { preview?: boolean; render?: string }): Promise<ReportAccess> {
  const db = createAdminClient();
  const { data: insp } = await db.from("inspections").select("id").eq("public_token", token).maybeSingle();
  if (!insp) return { inspectionId: null, mode: "locked" };
  const { data: rel } = await db.rpc("inspection_release_status", { iid: insp.id }).maybeSingle();
  const releasable = Boolean(rel?.releasable);
  if (verifyRender(token, opts.render)) return { inspectionId: insp.id, mode: releasable ? "client" : "preview" };
  if (releasable && !opts.preview) return { inspectionId: insp.id, mode: "client" };
  // Company members (signed in) can preview before release.
  const supabase = await createClient();
  const { data } = await supabase.from("inspections").select("id").eq("id", insp.id).maybeSingle();
  if (data) return { inspectionId: insp.id, mode: "preview" };
  return releasable ? { inspectionId: insp.id, mode: "client" } : { inspectionId: insp.id, mode: "locked" };
}
