// Service area for online booking: ZIP codes, or prefixes like "212*". Empty means anywhere.

export function parseServiceZips(text: string): string[] {
  return [...new Set(text.split(/[\s,;]+/).map((z) => z.trim()).filter((z) => /^\d{5}$|^\d{2,4}\*$/.test(z)))].slice(0, 500);
}

export function inServiceArea(zips: string[] | null | undefined, zip: string | null | undefined) {
  if (!zips?.length) return true;
  const z = (zip ?? "").trim().slice(0, 5);
  if (!/^\d{5}$/.test(z)) return false;
  return zips.some((a) => (a.endsWith("*") ? z.startsWith(a.slice(0, -1)) : a === z));
}
