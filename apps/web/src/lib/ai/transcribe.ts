import "server-only";

// Speech-to-text for voice notes. Deepgram's pre-recorded API over plain HTTPS.
// Key terms nudge the model toward trade words it would otherwise mishear.

const KEYTERMS = [
  "GFCI", "AFCI", "TPR valve", "efflorescence", "flashing", "downspout", "sump pump", "crawlspace", "joist",
  "sill plate", "double tap", "romex", "backdraft", "flue", "condensate", "fascia", "soffit", "grading", "WDI",
];

export function transcriptionConfigured() {
  return Boolean(process.env.DEEPGRAM_API_KEY);
}

export async function transcribe(audio: ArrayBuffer, contentType: string): Promise<string> {
  const params = new URLSearchParams({ model: "nova-3", smart_format: "true", punctuate: "true", language: "en-US" });
  for (const k of KEYTERMS) params.append("keyterm", k);
  const res = await fetch(`https://api.deepgram.com/v1/listen?${params}`, {
    method: "POST",
    headers: { Authorization: `Token ${process.env.DEEPGRAM_API_KEY}`, "Content-Type": contentType },
    body: audio,
  });
  const body = (await res.json().catch(() => ({}))) as {
    results?: { channels?: { alternatives?: { transcript?: string }[] }[] };
    err_msg?: string;
  };
  if (!res.ok) throw new Error(`Deepgram ${res.status}: ${body.err_msg ?? "transcription failed"}`);
  return body.results?.channels?.[0]?.alternatives?.[0]?.transcript?.trim() ?? "";
}
