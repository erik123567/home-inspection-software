import { NextResponse, type NextRequest } from "next/server";
import { agentInspection } from "@/lib/agent-portal";
import { signRender } from "@/lib/report-access";
import { pdfResponse, renderPdf } from "@/lib/pdf";

export const maxDuration = 60;

export async function GET(request: NextRequest, ctx: RouteContext<"/a/[token]/[inspectionId]/repairs.pdf">) {
  const { token, inspectionId } = await ctx.params;
  const access = await agentInspection(token, inspectionId);
  if (!access?.canSeeReport) return new NextResponse("Not available", { status: 403 });
  const origin = process.env.PDF_RENDER_ORIGIN ?? request.nextUrl.origin;
  const t = access.publicToken;
  return pdfResponse(await renderPdf(`${origin}/r/${t}/repairs?print=1&render=${signRender(t)}`), "repair-request.pdf");
}
