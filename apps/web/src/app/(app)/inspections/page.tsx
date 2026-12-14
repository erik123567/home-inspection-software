import Link from "next/link";
import { getContext } from "@/lib/session";
import { INSPECTION_LIST_SELECT } from "@/lib/queries";
import { InspectionRow, type InspectionListItem } from "@/components/inspections/inspection-row";
import { Empty, LinkButton, PageHeader } from "@/components/ui";
import { STATUS_LABEL } from "@/lib/format";

export const metadata = { title: "Inspections" };

const FILTERS = ["upcoming", "requested", "past", "published", "cancelled", "all"] as const;

export default async function InspectionsPage({ searchParams }: PageProps<"/inspections">) {
  const sp = await searchParams;
  const filter = (FILTERS as readonly string[]).includes(String(sp.filter)) ? String(sp.filter) : "upcoming";
  const { supabase, company } = await getContext();
  const now = new Date().toISOString();

  let q = supabase.from("inspections").select(INSPECTION_LIST_SELECT).limit(200);
  if (filter === "upcoming") q = q.gte("scheduled_start", now).neq("status", "cancelled").order("scheduled_start");
  else if (filter === "past") q = q.lt("scheduled_start", now).neq("status", "cancelled").order("scheduled_start", { ascending: false });
  else if (filter === "requested") q = q.eq("status", "requested").order("scheduled_start");
  else if (filter === "published") q = q.eq("status", "published").order("scheduled_start", { ascending: false });
  else if (filter === "cancelled") q = q.eq("status", "cancelled").order("scheduled_start", { ascending: false });
  else q = q.order("scheduled_start", { ascending: false, nullsFirst: true });
  const { data } = await q;
  const items = (data ?? []) as unknown as InspectionListItem[];

  return (
    <>
      <PageHeader title="Inspections" actions={<LinkButton href="/inspections/new">New inspection</LinkButton>} />
      <div className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link key={f} href={`/inspections?filter=${f}`}
            className={`rounded-full px-3 py-1 text-sm ${f === filter ? "bg-slate-900 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"}`}>
            {STATUS_LABEL[f] ?? f[0]!.toUpperCase() + f.slice(1)}
          </Link>
        ))}
      </div>
      {items.length ? (
        <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
          {items.map((i) => <InspectionRow key={i.id} i={i} timeZone={company.timezone} />)}
        </div>
      ) : <Empty>No inspections here.</Empty>}
    </>
  );
}
