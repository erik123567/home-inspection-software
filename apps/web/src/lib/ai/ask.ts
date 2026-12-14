import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { AI_MODEL } from "./match";

// Answers a client's question about their inspection report, using only what the report says.

const Answer = z.object({
  answerable: z.boolean().describe("false if the report doesn't contain the information needed"),
  answer: z.string().describe("Plain-English answer, 1 to 5 sentences"),
  refs: z.array(z.number().int()).describe("Reference numbers [#n] of the report items the answer is based on"),
});
export type ReportAnswer = { answerable: boolean; answer: string; itemIds: string[] };

const INSTRUCTIONS = `You answer questions from a homebuyer about their home inspection report, on behalf of the inspection company.

Rules:
- Use only the report below. If the report doesn't cover the question, set answerable to false and say the report doesn't address it and they should contact the inspector.
- Never add findings, causes, code requirements, prices or predictions that aren't in the report. Repair cost ranges may be repeated only as written in the report.
- Don't give legal, negotiation, insurance or purchase advice (for example whether to buy, what to ask the seller for). Point them to their agent or attorney for that.
- Don't downplay or overstate an issue: repeat the inspector's recommendation, including who should evaluate or repair it.
- For safety issues, say clearly that the inspector flagged it as a safety concern.
- Cite the items you used with their reference numbers in refs.
- Be friendly, calm and brief. Plain text, no markdown.`;

export type QaItem = { id: string; section: string; name: string; rating: string | null; notes: string | null; info: string;
  comments: { title: string; body: string; severity: string; location: string | null; cost: string | null }[] };

export function reportForQa(summary: string | null, items: QaItem[]) {
  const lines: string[] = [];
  if (summary) lines.push("SUMMARY", summary, "");
  items.forEach((it, k) => {
    lines.push(`[#${k + 1}] ${it.section} › ${it.name} (rating: ${it.rating ?? "not rated"})`);
    if (it.info) lines.push(`  Info: ${it.info}`);
    if (it.notes) lines.push(`  Notes: ${it.notes}`);
    for (const c of it.comments) lines.push(`  - [${c.severity}] ${c.title}${c.location ? ` (${c.location})` : ""}: ${c.body}${c.cost ? ` Typical cost: ${c.cost}.` : ""}`);
  });
  return lines.join("\n");
}

export async function askReport(report: string, items: QaItem[], question: string, history: { q: string; a: string }[]): Promise<ReportAnswer> {
  const client = new Anthropic();
  const messages: Anthropic.Beta.BetaMessageParam[] = [];
  for (const h of history.slice(-4)) messages.push({ role: "user", content: h.q }, { role: "assistant", content: h.a });
  messages.push({ role: "user", content: question });
  const response = await client.beta.messages.parse({
    model: AI_MODEL,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: "low", format: betaZodOutputFormat(Answer) },
    system: [
      { type: "text", text: INSTRUCTIONS },
      { type: "text", text: `<report>\n${report}\n</report>`, cache_control: { type: "ephemeral" } },
    ],
    messages,
  });
  if (response.stop_reason === "refusal") return { answerable: false, answer: "I can't help with that one. Please contact your inspector.", itemIds: [] };
  const out = response.parsed_output;
  if (!out) throw new Error("No answer came back.");
  const itemIds = [...new Set(out.refs)].map((n) => items[n - 1]?.id).filter((x): x is string => !!x).slice(0, 6);
  return { answerable: out.answerable, answer: out.answer.trim(), itemIds };
}
