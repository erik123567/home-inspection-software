import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { AI_MODEL } from "./match";

// Applies a spoken or typed instruction to one report comment ("make that a safety issue,
// it's at the kitchen sink, and say a licensed plumber"), keeping everything else as written.

const SEVERITIES = ["info", "maintenance", "recommendation", "deficiency", "safety"] as const;
const Revised = z.object({
  title: z.string(), body: z.string(), severity: z.enum(SEVERITIES), location: z.string().nullable(),
  changed: z.string().describe("A few words on what was changed"),
});
export type RevisedComment = z.infer<typeof Revised>;
export type CommentFields = { title: string; body: string; severity: string; location: string | null };

const INSTRUCTIONS = `You edit one comment in a home inspection report following the inspector's instruction, which may be dictated and informal.
Change only what the instruction asks for and keep the rest word for word. Keep the inspector's professional tone. Don't add findings, causes or recommendations the inspector didn't ask for.
Severity levels: info, maintenance, recommendation, deficiency, safety. "Location" is a short place such as "Kitchen, under sink".`;

export async function reviseComment(comment: CommentFields, instruction: string, itemName: string): Promise<RevisedComment> {
  const client = new Anthropic();
  const response = await client.beta.messages.parse({
    model: AI_MODEL,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: "low", format: betaZodOutputFormat(Revised) },
    system: INSTRUCTIONS,
    messages: [{ role: "user", content: `<item>${itemName}</item>\n<comment>\n${JSON.stringify(comment)}\n</comment>\n<instruction>${instruction}</instruction>` }],
  });
  if (response.stop_reason === "refusal") throw new Error("The edit was declined.");
  if (!response.parsed_output) throw new Error("No edit came back.");
  const r = response.parsed_output;
  return { ...r, title: r.title.trim().slice(0, 200) || comment.title, body: r.body.trim().slice(0, 10000) || comment.body, location: r.location?.trim().slice(0, 120) || null };
}
