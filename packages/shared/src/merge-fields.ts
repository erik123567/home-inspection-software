// Fills {{field}} placeholders in agreement and message templates.
export function renderMergeFields(body: string, values: Record<string, string | number | null | undefined>): string {
  return body.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (whole, key: string) => {
    const v = values[key.toLowerCase()];
    return v === null || v === undefined ? whole : String(v);
  });
}
