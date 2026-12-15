import Link from "next/link";
import { notFound } from "next/navigation";
import { agentInspection } from "@/lib/agent-portal";
import { loadRepairData } from "@/lib/repairs";
import { formatAddress, fullName } from "@/lib/format";
import { RepairBuilder } from "@/components/repairs/repair-builder";
import { saveAgentRepairs } from "./actions";

export const metadata = { title: "Repair request", robots: { index: false } };

export default async function AgentRepairs({ params }: PageProps<"/a/[token]/[inspectionId]/repairs">) {
  const { token, inspectionId } = await params;
  const access = await agentInspection(token, inspectionId);
  if (!access?.canSeeReport) notFound();
  const data = await loadRepairData(inspectionId);
  if (!data) notFound();
  const client = data.inspection.inspection_contacts.find((x) => x.role === "client")?.contacts;
  return (
    <main className="mx-auto max-w-3xl p-4 sm:p-8">
      <Link href={`/a/${token}`} className="text-sm text-slate-500 hover:underline">← Your inspections</Link>
      <h1 className="mt-1 text-2xl font-semibold">Repair request</h1>
      <p className="text-slate-600">{formatAddress(data.inspection.properties)} · Buyer: {fullName(client)}</p>
      <p className="mt-2 text-sm text-slate-600">Your buyer sees and edits this same list. <Link className="underline" href={`/a/${token}/${inspectionId}/report`}>Open the full report</Link>.</p>
      {data.request?.updated_by && <p className="mt-2 text-xs text-slate-500">Last saved by {data.request.updated_by}.</p>}
      <div className="mt-6">
        <RepairBuilder draftKey={`his-repairs-${data.inspection.id}`} comments={data.comments} initialLines={data.lines} initialNotes={data.request?.notes ?? null}
          save={saveAgentRepairs.bind(null, token, inspectionId)} pdfHref={`/a/${token}/${inspectionId}/repairs.pdf`} />
      </div>
    </main>
  );
}
