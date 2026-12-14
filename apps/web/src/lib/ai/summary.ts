import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { AI_MODEL } from "./match";

// Drafts the plain-English overview at the top of the report. The inspector edits it before
// publishing; it is never published without being saved by a person.

const Summary = z.object({
  overview: z.string().describe("2 to 4 sentences: overall condition and what matters most, in plain English"),
  key_findings: z.array(z.object({
    finding: z.string().describe("The issue in a few words, with where it is"),
    next_step: z.string().describe("What to do and who should do it"),
  })).describe("The most important findings, most urgent first, at most 8"),
});

const INSTRUCTIONS = `You write the summary page of a home inspection report for the homebuyer, on behalf of the licensed inspector who wrote the report.

Write only from the findings in the report. Do not add issues, causes, costs or code citations that are not in it. Do not guarantee anything, predict remaining life as fact, or call anything a code violation.
Put safety issues first, then major deficiencies, then items needing evaluation. Leave out routine maintenance unless there is nothing more important.
Use calm, plain language a first-time buyer understands. If the report has no significant issues, say so and return an empty list.`;

export async function draftSummary(reportText: string): Promise<string> {
  const client = new Anthropic();
  const response = await client.beta.messages.parse({
    model: AI_MODEL,
    max_tokens: 8000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: "medium", format: betaZodOutputFormat(Summary) },
    system: INSTRUCTIONS,
    messages: [{ role: "user", content: `<report>\n${reportText}\n</report>` }],
  });
  if (response.stop_reason === "refusal") throw new Error("The summary was declined.");
  if (response.stop_reason === "max_tokens") throw new Error("The report was too long to summarize in one pass.");
  const out = response.parsed_output;
  if (!out) throw new Error("The summary didn't come back.");
  const bullets = out.key_findings.slice(0, 8).map((k) => `• ${k.finding.trim()}: ${k.next_step.trim()}`);
  return [out.overview.trim(), ...(bullets.length ? ["", "Key findings:", ...bullets] : [])].join("\n");
}
