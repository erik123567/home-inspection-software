import "server-only";
import { createAdminClient } from "./supabase/admin";

export const isToken = (t: string) => /^[a-f0-9]{36}$/.test(t);

/** The agent behind a portal link, or null. */
export async function agentFromToken(token: string) {
  if (!isToken(token)) return null;
  const db = createAdminClient();
  const { data } = await db.from("contacts")
    .select("id, company_id, first_name, last_name, email, companies(name, slug, phone, email, timezone, agent_report_access, booking_enabled)")
    .eq("portal_token", token).eq("type", "agent").maybeSingle();
  return data?.companies ? data : null;
}

/**
 * An agent's view of one inspection. Only the buyer's agent gets the report and repair request,
 * and only once the client can see the report themselves. Listing agents see the schedule only.
 */
export async function agentInspection(token: string, inspectionId: string) {
  const agent = await agentFromToken(token);
  if (!agent || !/^[0-9a-f-]{36}$/.test(inspectionId)) return null;
  const db = createAdminClient();
  const { data: link } = await db.from("inspection_contacts").select("role, inspections!inner(id, public_token, company_id)")
    .eq("contact_id", agent.id).eq("inspection_id", inspectionId).in("role", ["buyer_agent", "listing_agent"]).limit(1).maybeSingle();
  if (!link || link.inspections.company_id !== agent.company_id) return null;
  const { data: rel } = await db.rpc("inspection_release_status", { iid: inspectionId }).maybeSingle();
  const canSeeReport = link.role === "buyer_agent" && agent.companies!.agent_report_access && Boolean(rel?.releasable);
  return { agent, role: link.role, inspectionId, publicToken: link.inspections.public_token, canSeeReport };
}
