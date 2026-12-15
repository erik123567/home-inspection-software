import { NextResponse, type NextRequest } from "next/server";
import { agentInspection } from "@/lib/agent-portal";
import { signRender } from "@/lib/report-access";
import { pdfResponse, renderPdf } from "@/lib/pdf";

export const maxDuration = 60;

export async function GET(request: NextRequest, ctx: RouteContext<"/a/[token]/[inspectionId]/report.pdf">) {
  const { token, inspectionId } = await ctx.params;
  const access = await agentInspection(token, inspectionId);
  if (!access?.canSeeReport) return new NextResponse("Not available", { status: 403 });
  const summary = request.nextUrl.searchParams.get("summary") === "1";
  const origin = process.env.PDF_RENDER_ORIGIN ?? request.nextUrl.origin;
  // Renders the client report page server-side; the agent never gets the client's own link.
  const t = access.publicToken;
  return pdfResponse(await renderPdf(`${origin}/r/${t}/report?print=1${summary ? "&summary=1" : ""}&render=${signRender(t)}`), summary ? "inspection-summary.pdf" : "inspection-report.pdf");
}
