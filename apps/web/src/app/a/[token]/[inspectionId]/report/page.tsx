import Link from "next/link";
import { notFound } from "next/navigation";
import { agentInspection } from "@/lib/agent-portal";
import { loadReport } from "@/lib/report-data";
import { ReportView } from "@/components/report-view";
import { ReportQa } from "@/components/report-qa";
import { qaEnabled } from "@/lib/report-qa";
import { askAgentReport } from "./actions";

export const metadata = { title: "Inspection report", robots: { index: false } };

export default async function AgentReport({ params }: PageProps<"/a/[token]/[inspectionId]/report">) {
  const { token, inspectionId } = await params;
  const access = await agentInspection(token, inspectionId);
  if (!access?.canSeeReport) notFound();
  const data = await loadReport(inspectionId);
  if (!data) notFound();
  return (
    <main className="pb-12">
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-slate-900 px-4 py-2 text-sm text-white">
        <Link href={`/a/${token}`} className="underline">← Your inspections</Link>
        <div className="flex gap-2">
          <Link className="rounded bg-white/10 px-3 py-1" href={`/a/${token}/${inspectionId}/repairs`}>Repair request</Link>
          <a className="rounded bg-white px-3 py-1 font-medium text-slate-900" href={`/a/${token}/${inspectionId}/report.pdf`}>Download PDF</a>
        </div>
      </div>
      <ReportView data={data} />
      {await qaEnabled(inspectionId) && <ReportQa ask={askAgentReport.bind(null, token, inspectionId)} inspectorName={data.inspection.inspection_inspectors[0]?.company_members?.display_name} />}
    </main>
  );
}
