import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { AI_MODEL } from "./match";

/** A short report caption for an inspection photo, using the item and its comments as context. */
export async function captionPhoto(image: { data: string; mediaType: "image/jpeg" | "image/png" | "image/webp" | "image/gif" }, context: string): Promise<string> {
  const client = new Anthropic();
  const response = await client.beta.messages.create({
    model: AI_MODEL,
    max_tokens: 2000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: "low" },
    system: "You write photo captions for home inspection reports. Reply with the caption only: under 12 words, plain and factual, describing what the photo shows (for example \"Corrosion at the water heater's cold supply fitting\"). Use the inspector's notes for context but only describe what is visible. No speculation about causes.",
    messages: [{ role: "user", content: [
      { type: "image", source: { type: "base64", media_type: image.mediaType, data: image.data } },
      { type: "text", text: `<context>\n${context}\n</context>\nCaption this photo.` },
    ] }],
  });
  if (response.stop_reason === "refusal") throw new Error("The caption was declined.");
  const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join(" ").trim().replace(/^["']|["']$/g, "");
  if (!text) throw new Error("No caption came back.");
  return text.slice(0, 140);
}
