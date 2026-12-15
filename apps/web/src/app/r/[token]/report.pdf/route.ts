import { NextResponse, type NextRequest } from "next/server";
import { reportAccess, signRender } from "@/lib/report-access";
import { pdfResponse, renderPdf } from "@/lib/pdf";

export const maxDuration = 60;

export async function GET(request: NextRequest, ctx: RouteContext<"/r/[token]/report.pdf">) {
  const { token } = await ctx.params;
  if (!/^[a-f0-9]{36}$/.test(token)) return new NextResponse("Not found", { status: 404 });
  const access = await reportAccess(token, { preview: request.nextUrl.searchParams.get("preview") === "1" });
  if (access.mode === "locked") return new NextResponse("Report not available yet", { status: 403 });
  const summary = request.nextUrl.searchParams.get("summary") === "1";
  const origin = process.env.PDF_RENDER_ORIGIN ?? request.nextUrl.origin;
  return pdfResponse(await renderPdf(`${origin}/r/${token}/report?print=1${summary ? "&summary=1" : ""}&render=${signRender(token)}`), summary ? "inspection-summary.pdf" : "inspection-report.pdf");
}
