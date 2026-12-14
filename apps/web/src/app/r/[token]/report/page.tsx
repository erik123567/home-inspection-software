import Link from "next/link";
import { notFound } from "next/navigation";
import { reportAccess } from "@/lib/report-access";
import { loadReport } from "@/lib/report-data";
import { ReportView } from "@/components/report-view";
import { ReportQa } from "@/components/report-qa";
import { qaEnabled } from "@/lib/report-qa";
import { askClientReport } from "./actions";

export const metadata = { title: "Inspection report", robots: { index: false } };

export default async function PublicReport({ params, searchParams }: PageProps<"/r/[token]/report">) {
  const { token } = await params;
  const sp = await searchParams;
  if (!/^[a-f0-9]{36}$/.test(token)) notFound();
  const access = await reportAccess(token, { preview: sp.preview === "1", render: typeof sp.render === "string" ? sp.render : undefined });
  if (access.mode === "locked" || !access.inspectionId) {
    return (
      <main className="mx-auto max-w-lg p-8 text-center">
        <h1 className="text-xl font-semibold">Your report isn&apos;t available yet</h1>
        <p className="mt-2 text-slate-600">It will appear once it&apos;s published and the agreement and payment are complete.</p>
        <Link className="mt-4 inline-block underline" href={`/r/${token}`}>Go to your inspection page</Link>
      </main>
    );
  }
  const data = await loadReport(access.inspectionId);
  if (!data) notFound();
  const print = sp.print === "1";
  return (
    <main className={print ? "" : "pb-12"}>
      {!print && (
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-slate-900 px-4 py-2 text-sm text-white print:hidden">
          <span>{access.mode === "preview" ? "Preview: the client can't see this until it's released." : "Inspection report"}</span>
          <a className="rounded bg-white px-3 py-1 font-medium text-slate-900" href={`/r/${token}/report.pdf${access.mode === "preview" ? "?preview=1" : ""}`}>Download PDF</a>
        </div>
      )}
      <ReportView data={data} print={print} />
      {!print && await qaEnabled(access.inspectionId) && (
        <ReportQa ask={askClientReport.bind(null, token)} inspectorName={data.inspection.inspection_inspectors[0]?.company_members?.display_name} />
      )}
    </main>
  );
}
