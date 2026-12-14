import { notFound } from "next/navigation";
import { getContext } from "@/lib/session";
import { Card, Empty, LinkButton, PageHeader } from "@/components/ui";
import { ContactForm } from "@/components/contact-form";
import { InspectionRow, type InspectionListItem } from "@/components/inspections/inspection-row";
import { INSPECTION_LIST_SELECT } from "@/lib/queries";
import { formatCents, fullName } from "@/lib/format";

export default async function ContactPage({ params }: PageProps<"/contacts/[id]">) {
  const { id } = await params;
  const { supabase, company, isOffice } = await getContext();
  const { data: contact } = await supabase.from("contacts").select("*").eq("id", id).maybeSingle();
  if (!contact) notFound();
  const [{ data: agencies }, { data: links }] = await Promise.all([
    supabase.from("agencies").select("id, name").order("name"),
    supabase.from("inspection_contacts").select("role, inspections(" + INSPECTION_LIST_SELECT + ")").eq("contact_id", id),
  ]);
  const inspections = ((links ?? []) as unknown as { inspections: InspectionListItem | null }[])
    .map((l) => l.inspections).filter((i): i is InspectionListItem => !!i)
    .sort((a, b) => (b.scheduled_start ?? "").localeCompare(a.scheduled_start ?? ""));
  const revenue = inspections.filter((i) => i.status !== "cancelled").reduce((t, i) => t + i.total_cents, 0);

  return (
    <>
      <PageHeader
        title={fullName(contact)}
        subtitle={<span className="capitalize">{contact.type}{contact.type === "agent" && ` · ${inspections.length} referrals · ${formatCents(revenue)}`}</span>}
        actions={isOffice ? <LinkButton href={`/inspections/new?${contact.type === "agent" ? "agent" : "client"}=${contact.id}`}>Book inspection</LinkButton> : null}
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Details"><ContactForm contact={contact} agencies={agencies ?? []} /></Card>
        <Card title="Inspections">
          {inspections.length
            ? <div className="-m-4 divide-y divide-slate-100">{inspections.map((i) => <InspectionRow key={i.id} i={i} timeZone={company.timezone} />)}</div>
            : <Empty>No inspections yet.</Empty>}
        </Card>
      </div>
    </>
  );
}
