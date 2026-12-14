import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { AI_MODEL } from "./match";

// Reads an equipment data plate (water heater, furnace, AC condenser, heat pump, boiler, panel)
// from a photo, and estimates the manufacture date from the serial number when the brand's
// serial format is known.

const Plate = z.object({
  readable: z.boolean().describe("false if this is not a data plate or it can't be read"),
  equipment: z.string().nullable().describe("What it is, e.g. 'gas water heater', 'air conditioner condenser', 'gas furnace'"),
  brand: z.string().nullable(),
  model: z.string().nullable().describe("Model number exactly as printed"),
  serial: z.string().nullable().describe("Serial number exactly as printed"),
  manufactured: z.string().nullable().describe("Manufacture date as YYYY-MM or YYYY, if printed or decodable"),
  date_source: z.enum(["printed", "serial_decoded", "unknown"]),
  capacity: z.string().nullable().describe("Size or rating, e.g. '50 gal', '3 ton', '80,000 BTU/h input'"),
  fuel: z.string().nullable(),
  notes: z.string().nullable().describe("Anything else useful, such as the refrigerant type or a hard-to-read character"),
});
export type PlateReading = z.infer<typeof Plate>;

const INSTRUCTIONS = `You read equipment data plates from photos taken by a home inspector.
Copy model and serial numbers exactly as printed; if a character is unclear, give your best reading and mention it in notes.
For the manufacture date: use a printed date if there is one. Otherwise decode it from the serial number only when you know that brand's serial format with confidence, and set date_source to "serial_decoded". If not sure, leave it null and set date_source to "unknown". Never guess.
If the photo is not a data plate or is unreadable, set readable to false.`;

export async function readDataPlate(image: { data: string; mediaType: "image/jpeg" | "image/png" | "image/webp" | "image/gif" }): Promise<PlateReading> {
  const client = new Anthropic();
  const response = await client.beta.messages.parse({
    model: AI_MODEL,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: "medium", format: betaZodOutputFormat(Plate) },
    system: INSTRUCTIONS,
    messages: [{ role: "user", content: [
      { type: "image", source: { type: "base64", media_type: image.mediaType, data: image.data } },
      { type: "text", text: "Read this data plate." },
    ] }],
  });
  if (response.stop_reason === "refusal") throw new Error("The reading was declined.");
  if (!response.parsed_output) throw new Error("The reading didn't come back.");
  return response.parsed_output;
}

/** Whole years between a YYYY or YYYY-MM date and now. */
export function ageYears(manufactured: string | null, now = new Date()): number | null {
  const m = manufactured?.match(/^(\d{4})(?:-(\d{2}))?/);
  if (!m) return null;
  const year = Number(m[1]), month = m[2] ? Number(m[2]) : 6;
  if (year < 1900 || year > now.getFullYear()) return null;
  return Math.max(0, Math.floor((now.getFullYear() * 12 + now.getMonth() + 1 - (year * 12 + month)) / 12));
}
