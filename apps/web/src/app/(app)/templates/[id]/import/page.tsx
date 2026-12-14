import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOffice } from "@/lib/session";
import { Card, PageHeader } from "@/components/ui";
import { CommentImport } from "./comment-import";

export const metadata = { title: "Import comments" };

export default async function ImportCommentsPage({ params }: PageProps<"/templates/[id]/import">) {
  const { id } = await params;
  const { supabase } = await requireOffice();
  const { data: t } = await supabase.from("templates").select("id, name").eq("id", id).maybeSingle();
  if (!t) notFound();
  return (
    <>
      <PageHeader title={`Import comments into ${t.name}`} subtitle={<Link href={`/templates/${id}`} className="hover:underline">← Back to template</Link>} />
      <Card className="mb-6">
        <div className="space-y-2 text-sm text-slate-700">
          <p>Upload a CSV of your comment library. Columns: <b>Section</b>, <b>Item</b>, <b>Title</b>, <b>Comment</b> (required), and optionally <b>Severity</b> or <b>Category</b>, <b>Cost low</b>/<b>Cost high</b> or a <b>Cost</b> range like &ldquo;$150 - $300&rdquo;, and <b>Default</b> (yes/no).</p>
          <p className="text-slate-500">Sections and items that don&apos;t exist yet are created. Words like Safety, Major defect, Repair, Recommend, Monitor and Maintenance in the category column are mapped to severities. Comments already in the item with the same title and text are skipped, so it&apos;s safe to run twice.</p>
        </div>
      </Card>
      <Card><CommentImport templateId={id} /></Card>
    </>
  );
}
