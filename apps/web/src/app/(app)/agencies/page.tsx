import Link from "next/link";
import { getContext } from "@/lib/session";
import { Empty, LinkButton, PageHeader, table } from "@/components/ui";

export const metadata = { title: "Agencies" };

export default async function AgenciesPage() {
  const { supabase } = await getContext();
  const { data } = await supabase.from("agencies").select("id, name, phone, email, contacts(count)").order("name");
  return (
    <>
      <PageHeader title="Agencies" actions={<LinkButton href="/agencies/new">Add agency</LinkButton>} />
      {data?.length ? (
        <div className={table.wrap}>
          <table className={table.table}>
            <thead><tr><th className={table.th}>Agency</th><th className={table.th}>Phone</th><th className={table.th}>Email</th><th className={`${table.th} text-right`}>Agents</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50">
                  <td className={table.td}><Link href={`/agencies/${a.id}`} className="font-medium text-slate-900 hover:underline">{a.name}</Link></td>
                  <td className={table.td}>{a.phone}</td><td className={table.td}>{a.email}</td>
                  <td className={`${table.td} text-right tabular-nums`}>{a.contacts[0]?.count ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty>No agencies yet.</Empty>}
    </>
  );
}
