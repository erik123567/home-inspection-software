import Link from "next/link";
import { getContext } from "@/lib/session";
import { Nav } from "@/components/nav";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { supabase, company, member, isOffice } = await getContext();
  const { count: unread } = isOffice
    ? await supabase.from("messages").select("id", { count: "exact", head: true }).eq("direction", "inbound").is("read_at", null)
    : { count: 0 };
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="flex flex-col gap-4 bg-slate-900 p-4 md:w-60 md:shrink-0">
        <Link href="/dashboard" className="px-3 text-base font-semibold text-white">{company.name}</Link>
        <Nav isOffice={isOffice} unread={unread ?? 0} />
        <div className="mt-auto hidden px-3 text-xs text-slate-400 md:block">
          <p className="truncate">{member.display_name} · {member.role}</p>
          <form action="/auth/signout" method="post"><button className="mt-1 hover:text-white">Sign out</button></form>
        </div>
      </aside>
      <main className="flex-1 p-4 md:p-8">{children}</main>
    </div>
  );
}
