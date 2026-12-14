import { notFound } from "next/navigation";
import { getContext } from "@/lib/session";
import { Card, Empty, Input, LinkButton, PageHeader } from "@/components/ui";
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
        <div className="space-y-6">
          <Card title="Details"><ContactForm contact={contact} agencies={agencies ?? []} /></Card>
          {contact.type === "agent" && contact.portal_token && (
            <Card title="Agent portal">
              <p className="mb-2 text-sm text-slate-600">
                This agent&apos;s private page: their upcoming and past inspections with you, plus reports and repair requests for their buyers once released.
                It&apos;s included automatically in messages sent to the agent.
              </p>
              <Input readOnly value={`${process.env.NEXT_PUBLIC_SITE_URL ?? ""}/a/${contact.portal_token}`} />
            </Card>
          )}
        </div>
        <Card title="Inspections">
          {inspections.length
            ? <div className="-m-4 divide-y divide-slate-100">{inspections.map((i) => <InspectionRow key={i.id} i={i} timeZone={company.timezone} />)}</div>
            : <Empty>No inspections yet.</Empty>}
        </Card>
      </div>
    </>
  );
}
