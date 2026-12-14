import Link from "next/link";
import { getContext } from "@/lib/session";
import { Empty, Input, LinkButton, PageHeader, table } from "@/components/ui";
import { fullName } from "@/lib/format";

export const metadata = { title: "Clients & agents" };
const TABS = [["client", "Clients"], ["agent", "Agents"], ["attorney", "Attorneys"], ["other", "Other"]] as const;

export default async function ContactsPage({ searchParams }: PageProps<"/contacts">) {
  const sp = await searchParams;
  const type = TABS.some(([t]) => t === sp.type) ? String(sp.type) : "client";
  const search = typeof sp.q === "string" ? sp.q.trim() : "";
  const { supabase } = await getContext();

  let q = supabase.from("contacts").select("id, first_name, last_name, email, phone, type, agencies(name), inspection_contacts(count)")
    .eq("type", type as "client").order("last_name").order("first_name").limit(300);
  if (search) {
    const s = search.replace(/[%,()]/g, " ");
    q = q.or(`first_name.ilike.%${s}%,last_name.ilike.%${s}%,email.ilike.%${s}%,phone.ilike.%${s}%`);
  }
  const { data } = await q;

  return (
    <>
      <PageHeader title="Clients & agents" actions={<div className="flex gap-2"><LinkButton href="/contacts/import" variant="secondary">Import CSV</LinkButton><LinkButton href={`/contacts/new?type=${type}`}>Add {type}</LinkButton></div>} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {TABS.map(([t, label]) => (
          <Link key={t} href={`/contacts?type=${t}`} className={`rounded-full px-3 py-1 text-sm ${t === type ? "bg-slate-900 text-white" : "bg-white ring-1 ring-slate-200"}`}>{label}</Link>
        ))}
        <form className="ml-auto"><input type="hidden" name="type" value={type} /><Input name="q" placeholder="Search name, email, phone" defaultValue={search} className="w-64" /></form>
      </div>
      {data?.length ? (
        <div className={table.wrap}>
          <table className={table.table}>
            <thead><tr><th className={table.th}>Name</th><th className={table.th}>Agency</th><th className={table.th}>Email</th><th className={table.th}>Phone</th><th className={`${table.th} text-right`}>Inspections</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className={table.td}><Link className="font-medium text-slate-900 hover:underline" href={`/contacts/${c.id}`}>{fullName(c)}</Link></td>
                  <td className={table.td}>{c.agencies?.name}</td>
                  <td className={table.td}>{c.email}</td>
                  <td className={table.td}>{c.phone}</td>
                  <td className={`${table.td} text-right tabular-nums`}>{c.inspection_contacts[0]?.count ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty>No contacts yet.</Empty>}
    </>
  );
}
