import "server-only";

// U.S. Consumer Product Safety Commission recall search (public, no key):
// https://www.saferproducts.gov/RestWebServices/Recall?format=json
// The API can't search by model, so we search by brand (and product words) and then look for
// the model number in each recall's product list.

export type RecallMatch = { number: string; title: string; date: string; url: string; hazard: string | null; remedy: string | null; exactModel: boolean };

type CpscRecall = {
  RecallNumber?: string; Title?: string; RecallDate?: string; URL?: string;
  Products?: { Name?: string; Model?: string; Description?: string }[];
  Hazards?: { Name?: string }[]; Remedies?: { Name?: string }[];
};

const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

export async function findRecalls(brand: string, model: string | null, equipment: string | null): Promise<RecallMatch[] | null> {
  if (!brand.trim()) return [];
  const url = new URL(process.env.CPSC_RECALL_URL ?? "https://www.saferproducts.gov/RestWebServices/Recall");
  url.searchParams.set("format", "json");
  url.searchParams.set("Manufacturer", brand.trim());
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { accept: "application/json" } });
    if (!res.ok) return null;
    const all = (await res.json()) as CpscRecall[];
    if (!Array.isArray(all)) return null;
    const m = model ? norm(model) : "";
    const words = (equipment ?? "").toLowerCase().split(/\W+/).filter((w) => w.length > 3);
    const out: RecallMatch[] = [];
    for (const r of all) {
      const products = r.Products ?? [];
      // Model lists are free text ("XG40T06EC36U1, XG50T06EC36U1" or ranges). Match when the plate's model
      // appears in it, or a listed model is a prefix of the plate's model (model families).
      const modelText = products.map((p) => `${p.Model ?? ""} ${p.Description ?? ""}`).join(" ");
      const listed = modelText.split(/[\s,;/]+/).map(norm).filter((x) => x.length >= 5);
      const exactModel = !!m && (norm(modelText).includes(m) || listed.some((x) => m.startsWith(x)));
      const text = `${r.Title ?? ""} ${products.map((p) => p.Name).join(" ")}`.toLowerCase();
      const sameKind = words.some((w) => text.includes(w));
      if (!exactModel && !sameKind) continue;
      out.push({
        number: r.RecallNumber ?? "", title: r.Title ?? "Recall", date: (r.RecallDate ?? "").slice(0, 10), url: r.URL ?? "https://www.cpsc.gov/Recalls",
        hazard: r.Hazards?.[0]?.Name ?? null, remedy: r.Remedies?.[0]?.Name ?? null, exactModel,
      });
    }
    return out.sort((a, b) => Number(b.exactModel) - Number(a.exactModel) || b.date.localeCompare(a.date)).slice(0, 5);
  } catch {
    return null;
  }
}
