import Link from "next/link";
import { notFound } from "next/navigation";
import { getContext } from "@/lib/session";
import { Card, Empty, LinkButton, PageHeader } from "@/components/ui";
import { AgencyForm } from "@/components/agency-form";
import { fullName } from "@/lib/format";

export default async function AgencyPage({ params }: PageProps<"/agencies/[id]">) {
  const { id } = await params;
  const { supabase } = await getContext();
  const { data: agency } = await supabase.from("agencies").select("*").eq("id", id).maybeSingle();
  if (!agency) notFound();
  const { data: agents } = await supabase.from("contacts").select("id, first_name, last_name, email, phone, inspection_contacts(count)").eq("agency_id", id).order("last_name");
  return (
    <>
      <PageHeader title={agency.name} actions={<LinkButton variant="secondary" href="/contacts/new?type=agent">Add agent</LinkButton>} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Details"><AgencyForm agency={agency} /></Card>
        <Card title="Agents">
          {agents?.length ? (
            <ul className="divide-y divide-slate-100 text-sm">
              {agents.map((a) => (
                <li key={a.id} className="flex justify-between py-2">
                  <Link href={`/contacts/${a.id}`} className="font-medium hover:underline">{fullName(a)}</Link>
                  <span className="text-slate-500">{a.inspection_contacts[0]?.count ?? 0} inspections</span>
                </li>
              ))}
            </ul>
          ) : <Empty>No agents linked to this agency.</Empty>}
        </Card>
      </div>
    </>
  );
}
