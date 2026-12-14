import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOffice } from "@/lib/session";
import { Button, Card, Field, Input, LinkButton, PageHeader, Select, Textarea } from "@/components/ui";
import { addItem, addSection, moveSection, saveComment, saveItem, saveSection, saveTemplate } from "../actions";

const SEV = ["info", "maintenance", "recommendation", "deficiency", "safety"];

export default async function TemplatePage({ params, searchParams }: PageProps<"/templates/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const { supabase } = await requireOffice();
  const { data: t } = await supabase.from("templates").select("*").eq("id", id).maybeSingle();
  if (!t) notFound();
  const { data: sections } = await supabase.from("template_sections").select("*").eq("template_id", id).order("sort_order");
  const sectionId = typeof sp.section === "string" ? sp.section : sections?.[0]?.id;
  const { data: items } = sectionId
    ? await supabase.from("template_items").select("*, comments_library(*)").eq("section_id", sectionId).order("sort_order")
    : { data: [] };
  const section = sections?.find((s) => s.id === sectionId);

  return (
    <>
      <PageHeader title={t.name} subtitle={<Link href="/templates" className="hover:underline">← All templates</Link>} actions={<LinkButton href={`/templates/${id}/import`} variant="secondary">Import comments (CSV)</LinkButton>} />
      <Card className="mb-6">
        <form action={saveTemplate} className="grid items-end gap-3 sm:grid-cols-4">
          <input type="hidden" name="id" value={t.id} />
          <Field label="Name"><Input name="name" defaultValue={t.name} /></Field>
          <Field label="Standard"><Input name="standard" defaultValue={t.standard ?? ""} placeholder="MD COMAR 09.36.07" /></Field>
          <Field label="Description"><Input name="description" defaultValue={t.description ?? ""} /></Field>
          <Button variant="secondary">Save</Button>
        </form>
      </Card>
      <div className="grid gap-6 lg:grid-cols-[16rem_1fr]">
        <aside className="space-y-2">
          <nav className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            {(sections ?? []).map((s) => (
              <div key={s.id} className={`flex items-center ${s.id === sectionId ? "bg-slate-900 text-white" : "hover:bg-slate-50"}`}>
                <Link href={`/templates/${id}?section=${s.id}`} className="flex-1 truncate px-3 py-2 text-sm">{s.name}</Link>
                <form action={moveSection} className="flex pr-1 text-xs">
                  <input type="hidden" name="template_id" value={id} /><input type="hidden" name="id" value={s.id} />
                  <button name="dir" value="-1" className="px-1 opacity-60 hover:opacity-100" aria-label="Move up">↑</button>
                  <button name="dir" value="1" className="px-1 opacity-60 hover:opacity-100" aria-label="Move down">↓</button>
                </form>
              </div>
            ))}
          </nav>
          <form action={addSection} className="flex gap-2">
            <input type="hidden" name="template_id" value={id} /><input type="hidden" name="sort_order" value={(sections?.length ?? 0)} />
            <Input name="name" placeholder="New section" required /><Button variant="secondary">Add</Button>
          </form>
        </aside>

        {section && (
          <div className="space-y-4">
            <Card>
              <form action={saveSection} className="grid gap-3">
                <input type="hidden" name="template_id" value={id} /><input type="hidden" name="id" value={section.id} />
                <Field label="Section name"><Input name="name" defaultValue={section.name} /></Field>
                <Field label="Scope / standards text" hint="Shown at the top of this section in the report."><Textarea name="description" defaultValue={section.description ?? ""} /></Field>
                <div className="flex gap-2"><Button variant="secondary">Save section</Button><Button variant="ghost" name="_delete" value="1">Delete section</Button></div>
              </form>
            </Card>
            {(items ?? []).map((it) => (
              <Card key={it.id} title={it.name}>
                <form action={saveItem} className="mb-4 grid gap-3 sm:grid-cols-2">
                  <input type="hidden" name="template_id" value={id} /><input type="hidden" name="id" value={it.id} />
                  <Field label="Item name"><Input name="name" defaultValue={it.name} /></Field>
                  <Field label="Information fields" hint='One per line, e.g. "Material: Asphalt shingle, Metal"'>
                    <Textarea name="info" rows={3} defaultValue={((it.info_fields ?? []) as { label: string; options: string[] }[]).map((f) => `${f.label}: ${f.options.join(", ")}`).join("\n")} />
                  </Field>
                  <div className="flex gap-2"><Button variant="secondary">Save item</Button><Button variant="ghost" name="_delete" value="1">Delete item</Button></div>
                </form>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Comment library</h4>
                <div className="space-y-3">
                  {[...it.comments_library].sort((a, b) => a.sort_order - b.sort_order).map((c) => <CommentForm key={c.id} templateId={id} itemId={it.id} c={c} />)}
                  <CommentForm templateId={id} itemId={it.id} />
                </div>
              </Card>
            ))}
            <form action={addItem} className="flex gap-2">
              <input type="hidden" name="template_id" value={id} /><input type="hidden" name="section_id" value={section.id} />
              <Input name="name" placeholder="New item" required /><Button variant="secondary">Add item</Button>
            </form>
          </div>
        )}
      </div>
    </>
  );
}

function CommentForm({ templateId, itemId, c }: { templateId: string; itemId: string; c?: { id: string; title: string; body: string; severity: string; is_default: boolean; cost_low_cents: number | null; cost_high_cents: number | null } }) {
  return (
    <form action={saveComment} className={`grid gap-2 rounded-md border p-3 sm:grid-cols-6 ${c ? "border-slate-200" : "border-dashed border-slate-300"}`}>
      <input type="hidden" name="template_id" value={templateId} /><input type="hidden" name="template_item_id" value={itemId} />
      {c && <input type="hidden" name="id" value={c.id} />}
      <Input name="title" defaultValue={c?.title} placeholder={c ? "" : "New comment title"} className="sm:col-span-2" required={!c} />
      <Select name="severity" defaultValue={c?.severity ?? "info"} className="sm:col-span-1">{SEV.map((s) => <option key={s} value={s}>{s}</option>)}</Select>
      <Input name="cost_low" defaultValue={c?.cost_low_cents != null ? c.cost_low_cents / 100 : ""} placeholder="Cost low $" />
      <Input name="cost_high" defaultValue={c?.cost_high_cents != null ? c.cost_high_cents / 100 : ""} placeholder="Cost high $" />
      <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="is_default" defaultChecked={c?.is_default} /> Auto-add</label>
      <Textarea name="body" defaultValue={c?.body} rows={2} className="sm:col-span-6" placeholder="Comment text" />
      <div className="flex gap-2 sm:col-span-6">
        <Button variant="secondary">{c ? "Save" : "Add comment"}</Button>
        {c && <Button variant="ghost" name="_delete" value="1">Delete</Button>}
      </div>
    </form>
  );
}
