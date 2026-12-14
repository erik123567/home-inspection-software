// Checks a report before it goes out. Pure function so the web editor and the phone run the same rules.

export type CheckItem = { id: string; name: string; section: string; rating: string | null };
export type CheckComment = { id: string; report_item_id: string; title: string; body: string; severity: string };
export type CheckMedia = { report_item_id: string | null; kind: string; upload_state: string };
export type CheckIssue = { level: "error" | "warning"; itemId: string | null; message: string };

const SERIOUS = new Set(["deficiency", "safety"]);

export function checkReport(items: CheckItem[], comments: CheckComment[], media: CheckMedia[]): CheckIssue[] {
  const issues: CheckIssue[] = [];
  const label = (i: CheckItem) => `${i.section} › ${i.name}`;
  // Unrated items, one line per section so a half-done report isn't 40 lines long.
  const sections = [...new Set(items.map((i) => i.section))];
  for (const sec of sections) {
    const unrated = items.filter((i) => i.section === sec && !i.rating);
    const first = unrated[0];
    if (!first) continue;
    if (unrated.length === 1) issues.push({ level: "warning", itemId: first.id, message: `${label(first)} isn't rated.` });
    else {
      const names = unrated.slice(0, 3).map((i) => i.name).join(", ") + (unrated.length > 3 ? ", …" : "");
      issues.push({ level: "warning", itemId: first.id, message: `${sec}: ${unrated.length} items aren't rated (${names}).` });
    }
  }
  for (const item of items) {
    const its = comments.filter((c) => c.report_item_id === item.id);
    const photos = media.filter((m) => m.report_item_id === item.id && m.kind !== "audio");
    const serious = its.filter((c) => SERIOUS.has(c.severity));
    const worst = serious[0]?.severity;
    if (item.rating === "deficient" && its.length === 0)
      issues.push({ level: "error", itemId: item.id, message: `${label(item)} is marked deficient but has no comment explaining why.` });
    if (serious.length && item.rating && item.rating !== "deficient")
      issues.push({ level: "warning", itemId: item.id, message: `${label(item)} has a ${worst} comment but is rated "${item.rating.replace("_", " ")}".` });
    if (serious.length && photos.length === 0)
      issues.push({ level: "warning", itemId: item.id, message: `${label(item)} has a ${worst} comment with no photo.` });
    for (const c of its) {
      if (!c.body.trim()) issues.push({ level: "error", itemId: item.id, message: `${label(item)}: the comment "${c.title}" has no text.` });
      else if (/^comment$/i.test(c.title.trim())) issues.push({ level: "warning", itemId: item.id, message: `${label(item)}: a comment still has the placeholder title "Comment".` });
    }
  }
  const pending = media.filter((m) => m.upload_state !== "uploaded").length;
  if (pending) issues.push({ level: "error", itemId: null, message: `${pending} photo${pending === 1 ? " hasn't" : "s haven't"} finished uploading.` });
  return issues.sort((a, b) => (a.level === b.level ? 0 : a.level === "error" ? -1 : 1));
}
