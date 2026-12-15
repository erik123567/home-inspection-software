import Link from "next/link";
import { notFound } from "next/navigation";
import { agentInspection } from "@/lib/agent-portal";
import { loadReport } from "@/lib/report-data";
import { InteractiveReport } from "@/components/report-interactive";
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
  const base = `/a/${token}/${inspectionId}`;
  return (
    <>
      <div className="bg-slate-900 px-4 py-2 text-sm text-white"><Link href={`/a/${token}`} className="underline">← Your inspections</Link></div>
      <InteractiveReport data={data} pdfHref={`${base}/report.pdf`} summaryPdfHref={`${base}/report.pdf?summary=1`} repairsHref={`${base}/repairs`}>
        {await qaEnabled(inspectionId) && <ReportQa ask={askAgentReport.bind(null, token, inspectionId)} inspectorName={data.inspection.inspection_inspectors[0]?.company_members?.display_name} />}
      </InteractiveReport>
    </>
  );
}
