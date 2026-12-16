import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { pdfResponse, renderPdf } from "@/lib/pdf";

export const maxDuration = 60;

export async function GET(request: NextRequest, ctx: RouteContext<"/r/[token]/invoice.pdf">) {
  const { token } = await ctx.params;
  if (!/^[a-f0-9]{36}$/.test(token)) return new NextResponse("Not found", { status: 404 });
  const { data } = await createAdminClient().from("inspections").select("invoices(number, status)").eq("public_token", token).maybeSingle();
  const inv = data?.invoices[0];
  if (!inv) return new NextResponse("Not found", { status: 404 });
  const origin = process.env.PDF_RENDER_ORIGIN ?? request.nextUrl.origin;
  return pdfResponse(await renderPdf(`${origin}/r/${token}/invoice`), `${inv.status === "paid" ? "receipt" : "invoice"}-${inv.number}.pdf`);
}
