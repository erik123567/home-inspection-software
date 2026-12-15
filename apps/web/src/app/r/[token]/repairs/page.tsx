import Link from "next/link";
import { notFound } from "next/navigation";
import { reportAccess } from "@/lib/report-access";
import { loadRepairData } from "@/lib/repairs";
import { formatAddress } from "@/lib/format";
import { RepairBuilder } from "@/components/repairs/repair-builder";
import { RepairDocument } from "@/components/repairs/repair-document";
import { saveClientRepairs } from "./actions";

export const metadata = { title: "Repair request", robots: { index: false } };

export default async function ClientRepairs({ params, searchParams }: PageProps<"/r/[token]/repairs">) {
  const { token } = await params;
  const sp = await searchParams;
  if (!/^[a-f0-9]{36}$/.test(token)) notFound();
  const access = await reportAccess(token, { preview: sp.preview === "1", render: typeof sp.render === "string" ? sp.render : undefined });
  if (access.mode === "locked" || !access.inspectionId) {
    return (
      <main className="mx-auto max-w-lg p-8 text-center">
        <h1 className="text-xl font-semibold">The repair request opens with your report</h1>
        <Link className="mt-4 inline-block underline" href={`/r/${token}`}>Go to your inspection page</Link>
      </main>
    );
  }
  const data = await loadRepairData(access.inspectionId);
  if (!data) notFound();
  if (sp.print === "1") return <div className="min-h-screen bg-white"><RepairDocument data={data} /></div>;

  const save = saveClientRepairs.bind(null, token);
  return (
    <main className="mx-auto max-w-3xl p-4 sm:p-8">
      <Link href={`/r/${token}`} className="text-sm text-slate-500 hover:underline">← Your inspection</Link>
      <h1 className="mt-1 text-2xl font-semibold">Repair request</h1>
      <p className="text-slate-600">{formatAddress(data.inspection.properties)}</p>
      <p className="mt-2 text-sm text-slate-600">
        Pick the items you want to ask the seller to fix, replace, or give a credit for. Your agent can see and edit this list too.
        Download the PDF to attach to your repair addendum.
      </p>
      {access.mode === "preview" && <p className="mt-3 rounded-md bg-amber-50 p-3 text-sm text-amber-900">Preview: only the client and their agent can edit this.</p>}
      {data.request?.updated_by && <p className="mt-2 text-xs text-slate-500">Last saved by {data.request.updated_by}.</p>}
      <div className="mt-6">
        <RepairBuilder draftKey={`his-repairs-${data.inspection.id}`} comments={data.comments} initialLines={data.lines} initialNotes={data.request?.notes ?? null}
          save={save} readOnly={access.mode !== "client"} pdfHref={`/r/${token}/repairs.pdf${access.mode === "preview" ? "?preview=1" : ""}`} />
      </div>
    </main>
  );
}
