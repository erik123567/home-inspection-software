import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { AI_MODEL, escape, libraryBlock, type LibraryEntry } from "./match";

// Turns a stretch of inspector speech (hands-free walk or a pass through the photo gallery) into
// report findings: split into separate issues, each placed in a report item, matched to the
// company's library or drafted, with the photos that go with it.

const SEVERITIES = ["info", "maintenance", "recommendation", "deficiency", "safety"] as const;

const Findings = z.object({
  findings: z.array(z.object({
    item_ref: z.number().int().nullable().describe("Reference number [#n] of the report item this belongs in, or null if you can't tell"),
    library_comment_id: z.string().nullable().describe("id of the library comment that says this, or null to draft one"),
    title: z.string(),
    body: z.string().describe("Comment text as it should appear in the report"),
    severity: z.enum(SEVERITIES),
    location: z.string().nullable().describe("Where it is, if the inspector said, else null"),
    photo_refs: z.array(z.string()).describe("Photo labels (P1, P2, …) that show this finding"),
    said: z.string().describe("The inspector's words this finding comes from, quoted briefly"),
    confidence: z.number().describe("0 to 1: how sure you are about the finding and where it goes"),
  })),
});
export type Finding = z.infer<typeof Findings>["findings"][number];

const INSTRUCTIONS = `You help a licensed home inspector write their report from what they said out loud during the inspection.

You get a timeline of the inspector's speech. In a hands-free walk it is continuous talk with photos taken in between (a photo usually shows what was said just before or just after it). In a gallery pass, each photo comes with what the inspector said while looking at it.

Your job:
- Split the speech into separate reportable findings. Ignore small talk, talking to clients, reminders to self, and narration with nothing to report ("now heading to the attic").
- Place each finding in the report item it belongs to, using the numbered outline. Use what was said, the room or system mentioned, and the order of the walk. If you can't tell, use null rather than guessing.
- Prefer the inspector's own comment library: when a library comment says the same thing, return its id with its title, body and severity unchanged. Otherwise draft a comment in the library's voice: what was observed, why it matters, who should correct it. Never invent facts, measurements or causes the inspector didn't say.
- Put where it is in location, not in the body.
- Attach the photos that show the finding. A photo can belong to more than one finding. Don't attach photos that clearly show something else.
- Observations with nothing wrong (for example "water heater is gas, 50 gallon, 2015") can be info findings when they describe the item.
- Severity: info, maintenance, recommendation, deficiency, safety.`;

export type OutlineItem = { ref: number; id: string; section: string; name: string };
export type TimelineEntry = { at: number; kind: "speech"; text: string } | { at: number; kind: "photo"; label: string; note?: string };

const mmss = (ms: number) => `${String(Math.floor(ms / 60000)).padStart(2, "0")}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

export async function placeFindings(opts: {
  mode: "handsfree" | "gallery";
  library: LibraryEntry[];
  outline: OutlineItem[];
  timeline: TimelineEntry[];
  images?: { label: string; data: string; mediaType: "image/jpeg" | "image/png" | "image/webp" }[];
}): Promise<Finding[]> {
  const client = new Anthropic();
  const outline = opts.outline.map((o) => `[#${o.ref}] ${escape(o.section)} › ${escape(o.name)}`).join("\n");
  const timeline = opts.timeline.map((t) => t.kind === "speech"
    ? `[${mmss(t.at)}] ${escape(t.text)}`
    : `[${mmss(t.at)}] PHOTO ${t.label}${t.note ? `: inspector said "${escape(t.note)}"` : ""}`).join("\n");
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  for (const img of opts.images ?? []) {
    content.push({ type: "text", text: `Photo ${img.label}:` }, { type: "image", source: { type: "base64", media_type: img.mediaType, data: img.data } });
  }
  content.push({ type: "text", text: `<mode>${opts.mode === "handsfree" ? "hands-free walk" : "gallery pass"}</mode>\n<timeline>\n${timeline}\n</timeline>` });

  const response = await client.beta.messages.parse({
    model: AI_MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: "medium", format: betaZodOutputFormat(Findings) },
    system: [
      { type: "text", text: INSTRUCTIONS },
      // Library, then this report's outline: both stable for the whole inspection, so later windows hit the cache.
      { type: "text", text: libraryBlock(opts.library) },
      { type: "text", text: `<report_outline>\n${outline}\n</report_outline>`, cache_control: { type: "ephemeral" } },
    ],
    messages: [{ role: "user", content }],
  });
  if (response.stop_reason === "refusal") throw new Error("The model declined this session.");
  if (response.stop_reason === "max_tokens") throw new Error("Too much in one pass.");
  if (!response.parsed_output) throw new Error("No findings came back.");

  const byId = new Map(opts.library.map((c) => [c.id, c]));
  const refs = new Set(opts.outline.map((o) => o.ref));
  return response.parsed_output.findings.map((f) => {
    const lib = f.library_comment_id ? byId.get(f.library_comment_id) : undefined;
    return {
      ...f,
      item_ref: f.item_ref != null && refs.has(f.item_ref) ? f.item_ref : null,
      library_comment_id: lib ? lib.id : null,
      title: lib ? lib.title : f.title.trim().slice(0, 200),
      body: lib ? lib.body : f.body.trim().slice(0, 10000),
      severity: lib ? lib.severity : f.severity,
      confidence: Math.max(0, Math.min(1, f.confidence)),
      photo_refs: [...new Set(f.photo_refs)],
      said: f.said.trim().slice(0, 1000),
    };
  });
}
