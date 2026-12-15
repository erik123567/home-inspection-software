import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { Enums } from "@his/db";

// Matches what the inspector said about an item to the company's own comment library.
// The library goes in a cached system block, so repeat calls for the same company are cheap.

export const AI_MODEL = "claude-opus-5-5";

export function aiConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic());

export type LibraryEntry = {
  id: string;
  title: string;
  body: string;
  severity: Enums<"comment_severity">;
  /** "Section › Item" the comment belongs to, or null for comments usable anywhere. */
  item: string | null;
};

const SEVERITIES = ["info", "maintenance", "recommendation", "deficiency", "safety"] as const;

const Suggestions = z.object({
  suggestions: z.array(
    z.object({
      library_comment_id: z.string().nullable().describe("id of the library comment that fits, or null to draft a new comment"),
      title: z.string().describe("Short comment title"),
      body: z.string().describe("Comment text as it should appear in the report"),
      severity: z.enum(SEVERITIES),
      location: z.string().nullable().describe("Where the issue is, if the inspector said (e.g. 'NE corner of basement'), else null"),
      confidence: z.number().describe("0 to 1: how sure you are this is what the inspector meant"),
      reason: z.string().describe("One short sentence on why this fits"),
    }),
  ),
});
export type Suggestion = z.infer<typeof Suggestions>["suggestions"][number];

const INSTRUCTIONS = `You help a licensed home inspector write their report. While on site they dictate quick, informal notes about one report item. Your job is to turn each note into report comments.

How to work:
- Prefer the inspector's own comment library below. When a library comment says what the note says, return its id with its title, body and severity unchanged. Inspectors trust their library wording; do not rewrite it.
- If one note mentions several separate issues, return one suggestion per issue.
- If no library comment fits an issue, set library_comment_id to null and draft a comment in the same voice and length as the library: what was observed, why it matters, and who should correct it (for example "a qualified electrician"). Do not invent facts, measurements or causes the inspector did not say.
- If the inspector says where the issue is, put that in location. Do not put the location in the body.
- Severity: info (observation only), maintenance (routine upkeep), recommendation (should be addressed), deficiency (not functioning as intended or needs repair), safety (a safety hazard).
- Confidence reflects how sure you are about what the inspector meant, not how serious the issue is. Use below 0.5 for guesses.
- Return an empty list if the note has no reportable observation (for example a reminder to self or background noise).
- Return at most 4 suggestions.`;

export function libraryBlock(library: LibraryEntry[]) {
  const lines = library.map(
    (c) =>
      `<comment id="${c.id}" item="${escape(c.item ?? "Any item")}" severity="${c.severity}">\n<title>${escape(c.title)}</title>\n<body>${escape(c.body)}</body>\n</comment>`,
  );
  return `<comment_library>\n${lines.join("\n")}\n</comment_library>`;
}
export const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function matchNote(opts: {
  library: LibraryEntry[];
  item: { section: string; name: string };
  transcript: string;
}): Promise<{ suggestions: Suggestion[]; usage: Anthropic.Beta.BetaUsage }> {
  const response = await anthropic().beta.messages.parse({
    model: AI_MODEL,
    max_tokens: 8000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: "medium", format: betaZodOutputFormat(Suggestions) },
    system: [
      { type: "text", text: INSTRUCTIONS },
      // Library order is stable (see loadLibrary) so this prefix caches across notes.
      { type: "text", text: libraryBlock(opts.library), cache_control: { type: "ephemeral" } },
    ],
    messages: [
      {
        role: "user",
        content: `<report_item section="${escape(opts.item.section)}">${escape(opts.item.name)}</report_item>\n<inspector_note>${escape(opts.transcript)}</inspector_note>`,
      },
    ],
  });

  if (response.stop_reason === "refusal") throw new Error("The model declined this note.");
  if (response.stop_reason === "max_tokens") throw new Error("The model ran out of room for this note.");
  const parsed = response.parsed_output;
  if (!parsed) throw new Error("The model did not return suggestions.");

  // Only trust ids that really are in this company's library; clamp confidence.
  const byId = new Map(opts.library.map((c) => [c.id, c]));
  const suggestions = parsed.suggestions.slice(0, 4).map((s) => {
    const lib = s.library_comment_id ? byId.get(s.library_comment_id) : undefined;
    return {
      ...s,
      library_comment_id: lib ? lib.id : null,
      title: lib ? lib.title : s.title,
      body: lib ? lib.body : s.body,
      severity: lib ? lib.severity : s.severity,
      confidence: Math.max(0, Math.min(1, s.confidence)),
    };
  });
  return { suggestions, usage: response.usage };
}
