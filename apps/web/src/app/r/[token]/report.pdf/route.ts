import { NextResponse, type NextRequest } from "next/server";
import { reportAccess, signRender } from "@/lib/report-access";

export const maxDuration = 60;

async function launch() {
  const puppeteer = (await import("puppeteer-core")).default;
  if (process.env.CHROME_PATH) {
    return puppeteer.launch({ executablePath: process.env.CHROME_PATH, args: ["--no-sandbox"] });
  }
  // Serverless (Vercel): bundled Chromium
  const chromium = (await import("@sparticuz/chromium")).default;
  return puppeteer.launch({ args: chromium.args, executablePath: await chromium.executablePath(), headless: true });
}

// PDF is rendered from the same HTML as the web report, so the two never drift apart.
export async function GET(request: NextRequest, ctx: RouteContext<"/r/[token]/report.pdf">) {
  const { token } = await ctx.params;
  if (!/^[a-f0-9]{36}$/.test(token)) return new NextResponse("Not found", { status: 404 });
  const access = await reportAccess(token, { preview: request.nextUrl.searchParams.get("preview") === "1" });
  if (access.mode === "locked") return new NextResponse("Report not available yet", { status: 403 });

  const origin = process.env.PDF_RENDER_ORIGIN ?? request.nextUrl.origin;
  const url = `${origin}/r/${token}/report?print=1&render=${signRender(token)}`;
  const browser = await launch();
  try {
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: "networkidle0", timeout: 45_000 });
    const pdf = await page.pdf({
      format: "Letter", printBackground: true, margin: { top: "0.5in", bottom: "0.6in", left: "0.4in", right: "0.4in" },
      displayHeaderFooter: true, headerTemplate: "<span></span>",
      footerTemplate: '<div style="font-size:8px;width:100%;text-align:center;color:#64748b">Page <span class="pageNumber"></span> of <span class="totalPages"></span></div>',
    });
    return new NextResponse(Buffer.from(pdf), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="inspection-report.pdf"`, "Cache-Control": "private, no-store" },
    });
  } finally {
    await browser.close();
  }
}
