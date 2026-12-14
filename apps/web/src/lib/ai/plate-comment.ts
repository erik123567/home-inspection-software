import "server-only";
import { ageYears, readDataPlate } from "./data-plate";
import { findRecalls } from "@/lib/recalls";

export type PlateComment = { title: string; body: string; severity: "info" | "recommendation"; caption: string };
export type PlateResult = { error?: string; comment?: PlateComment; recallCheck?: "ok" | "unavailable" };
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;

/** Data plate photo (base64) → a report comment with equipment details, age and any matching CPSC recall. */
export async function plateComment(base64: string, mediaType: string): Promise<PlateResult> {
  if (base64.length > 7_000_000) return { error: "That photo is too large to read (over 5 MB)." };
  if (!(TYPES as readonly string[]).includes(mediaType)) return { error: "Use a JPEG or PNG photo." };
  let plate;
  try {
    plate = await readDataPlate({ data: base64, mediaType: mediaType as (typeof TYPES)[number] });
  } catch (e) {
    console.error("data plate", e);
    return { error: "Couldn't read the plate right now. Try again in a minute." };
  }
  if (!plate.readable) return { error: "That doesn't look like a readable data plate. Try a closer, straight-on photo." };

  const what = [plate.brand, plate.equipment].filter(Boolean).join(" ") || "Equipment";
  const age = ageYears(plate.manufactured);
  const when = plate.manufactured
    ? `Manufactured ${plate.manufactured}${age != null ? ` (about ${age} year${age === 1 ? "" : "s"} old)` : ""}${plate.date_source === "serial_decoded" ? ", estimated from the serial number" : ""}.`
    : "The manufacture date could not be determined from the data plate.";
  const lines = [
    `Data plate: ${what}${plate.capacity ? `, ${plate.capacity}` : ""}${plate.fuel && !what.toLowerCase().includes(plate.fuel.toLowerCase()) ? `, ${plate.fuel}` : ""}.`,
    [plate.model && `Model ${plate.model}`, plate.serial && `serial ${plate.serial}`].filter(Boolean).join(", ") + ".",
    when,
  ].filter((l) => l !== ".");

  const recalls = plate.brand ? await findRecalls(plate.brand, plate.model, plate.equipment) : [];
  const exact = (recalls ?? []).filter((r) => r.exactModel);
  let severity: PlateComment["severity"] = "info";
  if (exact.length) {
    severity = "recommendation";
    for (const r of exact.slice(0, 2)) lines.push(`This model appears in a U.S. CPSC recall (${r.number}, ${r.date}): ${r.title}.${r.hazard ? ` Hazard: ${r.hazard}.` : ""} Recommend contacting the manufacturer to confirm whether this unit is affected and arrange the remedy. ${r.url}`);
  }
  return {
    comment: { title: exact.length ? `${what}: possible recall` : `${what} information`, body: lines.join(" "), severity,
      caption: `${what}${plate.manufactured ? `, ${plate.manufactured.slice(0, 4)}` : ""}` },
    recallCheck: recalls === null ? "unavailable" : "ok",
  };
}
