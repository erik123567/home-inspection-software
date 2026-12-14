import { getContext } from "@/lib/session";
import { INSPECTION_LIST_SELECT } from "@/lib/queries";
import { InspectionRow, type InspectionListItem } from "@/components/inspections/inspection-row";
import { Card, Empty, LinkButton, PageHeader } from "@/components/ui";
import { formatCents } from "@/lib/format";
import { localDate, zonedToUtc } from "@his/shared";

export const metadata = { title: "Today" };

export default async function Dashboard() {
  const { supabase, company, member } = await getContext();
  const tz = company.timezone;
  const today = localDate(new Date(), tz);
  const start = zonedToUtc(today, "00:00", tz);
  const tomorrow = new Date(start.getTime() + 86_400_000);
  const weekOut = new Date(start.getTime() + 8 * 86_400_000);

  const [todayRes, upcomingRes, requestedRes, unpaidRes] = await Promise.all([
    supabase.from("inspections").select(INSPECTION_LIST_SELECT).neq("status", "cancelled")
      .gte("scheduled_start", start.toISOString()).lt("scheduled_start", tomorrow.toISOString()).order("scheduled_start"),
    supabase.from("inspections").select(INSPECTION_LIST_SELECT).neq("status", "cancelled")
      .gte("scheduled_start", tomorrow.toISOString()).lt("scheduled_start", weekOut.toISOString()).order("scheduled_start"),
    supabase.from("inspections").select(INSPECTION_LIST_SELECT).eq("status", "requested").order("scheduled_start"),
    supabase.from("invoices").select("total_cents, amount_paid_cents").eq("status", "open"),
  ]);
  const todays = (todayRes.data ?? []) as unknown as InspectionListItem[];
  const upcoming = (upcomingRes.data ?? []) as unknown as InspectionListItem[];
  const requested = (requestedRes.data ?? []) as unknown as InspectionListItem[];
  const outstanding = (unpaidRes.data ?? []).reduce((t, i) => t + i.total_cents - i.amount_paid_cents, 0);

  return (
    <>
      <PageHeader
        title={`Good ${greeting(tz)}, ${member.display_name.split(" ")[0]}`}
        subtitle={new Intl.DateTimeFormat("en-US", { timeZone: tz, dateStyle: "full" }).format(new Date())}
        actions={<LinkButton href="/inspections/new">New inspection</LinkButton>}
      />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Today" value={String(todays.length)} />
        <Stat label="Next 7 days" value={String(upcoming.length)} />
        <Stat label="Need confirming" value={String(requested.length)} />
        <Stat label="Unpaid" value={formatCents(outstanding)} />
      </div>
      <div className="space-y-6">
        {requested.length > 0 && (
          <Card title="Online bookings to confirm">
            <List items={requested} tz={tz} />
          </Card>
        )}
        <Card title="Today">{todays.length ? <List items={todays} tz={tz} /> : <Empty>No inspections today.</Empty>}</Card>
        <Card title="Next 7 days">{upcoming.length ? <List items={upcoming} tz={tz} /> : <Empty>Nothing booked this week yet.</Empty>}</Card>
      </div>
    </>
  );
}

function List({ items, tz }: { items: InspectionListItem[]; tz: string }) {
  return <div className="-m-4 divide-y divide-slate-100">{items.map((i) => <InspectionRow key={i.id} i={i} timeZone={tz} />)}</div>;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function greeting(tz: string) {
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(new Date()));
  return h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
}
