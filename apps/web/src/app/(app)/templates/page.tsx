import Link from "next/link";
import { requireOffice } from "@/lib/session";
import { Button, Card, Input, PageHeader } from "@/components/ui";
import { createTemplate } from "./actions";

export const metadata = { title: "Templates" };

export default async function TemplatesPage() {
  const { supabase } = await requireOffice();
  const { data } = await supabase.from("templates").select("id, name, standard, description, template_sections(count)").order("name");
  return (
    <>
      <PageHeader title="Report templates" subtitle="Sections, items, and your comment library." />
      <div className="grid gap-4 sm:grid-cols-2">
        {(data ?? []).map((t) => (
          <Link key={t.id} href={`/templates/${t.id}`} className="rounded-lg border border-slate-200 bg-white p-4 hover:border-slate-400">
            <p className="font-semibold">{t.name}</p>
            <p className="text-sm text-slate-500">{t.standard ?? "Custom"} · {t.template_sections[0]?.count ?? 0} sections</p>
            {t.description && <p className="mt-2 text-sm text-slate-600">{t.description}</p>}
          </Link>
        ))}
        <Card title="New template">
          <form action={createTemplate} className="flex gap-2"><Input name="name" placeholder="e.g. 4-point insurance inspection" required /><Button>Create</Button></form>
        </Card>
      </div>
    </>
  );
}
