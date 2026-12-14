import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { AI_MODEL } from "./match";

// Proofreads a finished report before it goes to the client: the things a second set of eyes
// in the office would catch. Rule-based checks (unrated items, missing photos) run separately.

const KINDS = ["contradiction", "wrong_item", "unclear", "wording", "spelling", "missing_recommendation", "overstatement"] as const;

const Review = z.object({
  issues: z.array(z.object({
    item: z.string().describe("Section › Item the issue is in, exactly as written in the report"),
    comment_title: z.string().nullable().describe("Title of the comment the issue is in, or null if it is about the item"),
    kind: z.enum(KINDS),
    problem: z.string().describe("One sentence: what is wrong"),
    suggestion: z.string().describe("Corrected text or a concrete fix"),
  })),
});
export type ReviewIssue = z.infer<typeof Review>["issues"][number];

const INSTRUCTIONS = `You proofread home inspection reports for a licensed home inspector before the report goes to their client. Find real problems only; a clean report returns an empty list.

Look for:
- contradiction: the rating and the comments disagree (for example rated "Inspected" with a comment saying it does not work), or two comments contradict each other.
- wrong_item: a comment that clearly belongs to a different item or section.
- unclear: a comment a homebuyer could not act on (vague, missing what was observed or where).
- wording: unprofessional, alarming or chatty wording, or leftover dictation artifacts ("um", "note to self").
- spelling: spelling or grammar mistakes. Quote the corrected sentence.
- missing_recommendation: a deficiency or safety comment that does not say what to do or who should do it (for example "a licensed electrician").
- overstatement: claims an inspector should not make in a visual inspection, such as guarantees, code-violation determinations, or predicting remaining life as fact.

Do not comment on style preferences, on items with no comments, or on the inspector's ratings unless they contradict the comments. Keep each problem to one sentence. Return at most 25 issues, most important first.`;

export async function reviewReport(reportText: string): Promise<ReviewIssue[]> {
  const client = new Anthropic();
  const response = await client.beta.messages.parse({
    model: AI_MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: "medium", format: betaZodOutputFormat(Review) },
    system: INSTRUCTIONS,
    messages: [{ role: "user", content: `<report>\n${reportText}\n</report>` }],
  });
  if (response.stop_reason === "refusal") throw new Error("The review was declined.");
  if (response.stop_reason === "max_tokens") throw new Error("The report was too long to review in one pass.");
  if (!response.parsed_output) throw new Error("The review didn't come back.");
  return response.parsed_output.issues.slice(0, 25);
}

/** Plain-text report for the reviewer. */
export function reportAsText(
  sections: { id: string; name: string }[],
  items: { id: string; section_id: string; name: string; rating: string | null; info_values: unknown; notes: string | null }[],
  comments: { report_item_id: string; title: string; body: string; severity: string; location: string | null }[],
) {
  const out: string[] = [];
  for (const s of sections) {
    for (const it of items.filter((i) => i.section_id === s.id)) {
      const its = comments.filter((c) => c.report_item_id === it.id);
      const info = Object.entries((it.info_values ?? {}) as Record<string, string>).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join("; ");
      if (!its.length && !it.notes && !info) continue;
      out.push(`## ${s.name} › ${it.name} (rating: ${it.rating ?? "not rated"})`);
      if (info) out.push(info);
      if (it.notes) out.push(`Notes: ${it.notes}`);
      for (const c of its) out.push(`- [${c.severity}] ${c.title}${c.location ? ` (${c.location})` : ""}: ${c.body}`);
    }
  }
  return out.join("\n");
}
