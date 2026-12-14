import { buildIcs } from "@his/shared";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatAddress, fullName } from "@/lib/format";

export const dynamic = "force-dynamic";

/**
 * Private iCalendar feed for one team member: their inspections, or every inspection in the
 * company with ?all=1 for owners and office staff. Subscribe from Google, Apple or Outlook Calendar.
 */
export async function GET(req: Request, ctx: RouteContext<"/api/public/calendar/[token]">) {
  const { token } = await ctx.params;
  const all = new URL(req.url).searchParams.get("all") === "1";
  const db = createAdminClient();
  const { data: member } = await db.from("company_members")
    .select("id, company_id, role, display_name, is_active, companies(name)").eq("calendar_token", token.replace(/\.ics$/, "")).maybeSingle();
  if (!member || !member.is_active) return new Response("Not found", { status: 404 });
  const everyone = all && member.role !== "inspector";

  const since = new Date(Date.now() - 60 * 86_400_000).toISOString();
  const until = new Date(Date.now() + 365 * 86_400_000).toISOString();
  let q = db.from("inspections").select(`id, number, status, scheduled_start, scheduled_end, access_notes, updated_at,
      properties(street, unit, city, state_code, postal_code, square_feet, year_built, foundation),
      inspection_services(name),
      inspection_contacts(role, contacts(first_name, last_name, phone, email)),
      inspection_inspectors!inner(member_id, company_members(display_name))`)
    .eq("company_id", member.company_id).not("scheduled_start", "is", null)
    .gte("scheduled_start", since).lt("scheduled_start", until).order("scheduled_start").limit(2000);
  if (!everyone) q = q.eq("inspection_inspectors.member_id", member.id);
  const { data: jobs, error } = await q;
  if (error) return new Response("Feed unavailable", { status: 500 });

  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  const events = (jobs ?? []).map((j) => {
    const start = new Date(j.scheduled_start!);
    const end = j.scheduled_end ? new Date(j.scheduled_end) : new Date(start.getTime() + 3 * 3_600_000);
    const address = formatAddress(j.properties);
    const people = j.inspection_contacts.map((c) => {
      const label = { client: "Client", buyer_agent: "Buyer's agent", listing_agent: "Listing agent", attorney: "Attorney", other: "Contact" }[c.role];
      return c.contacts ? `${label}: ${fullName(c.contacts)}${c.contacts.phone ? `, ${c.contacts.phone}` : ""}` : "";
    }).filter(Boolean);
    const p = j.properties;
    const facts = [p?.square_feet && `${p.square_feet.toLocaleString()} sq ft`, p?.year_built && `built ${p.year_built}`, p?.foundation].filter(Boolean).join(", ");
    const who = everyone ? j.inspection_inspectors.map((x) => x.company_members?.display_name).filter(Boolean).join(", ") : "";
    return {
      uid: `${j.id}@inspections`,
      start, end, updated: new Date(j.updated_at), cancelled: j.status === "cancelled",
      summary: `${j.status === "requested" ? "Requested: " : ""}${j.inspection_services.map((s) => s.name).join(" + ") || "Inspection"} · ${address.split(",")[0]}${who ? ` (${who})` : ""}`,
      location: address,
      description: [`Inspection #${j.number}`, facts, ...people, j.access_notes && `Access: ${j.access_notes}`, `${site}/inspections/${j.id}`].filter(Boolean).join("\n"),
      url: site ? `${site}/inspections/${j.id}` : undefined,
    };
  });
  const name = `${member.companies?.name ?? "Inspections"}${everyone ? "" : ` · ${member.display_name}`}`;
  return new Response(buildIcs(name, events), {
    headers: { "content-type": "text/calendar; charset=utf-8", "cache-control": "private, max-age=300", "content-disposition": 'inline; filename="inspections.ics"' },
  });
}
