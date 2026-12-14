"use client";
import { mapComments } from "@his/shared";
import { CsvImport } from "@/components/csv-import";
import { LinkButton } from "@/components/ui";
import { importComments } from "./actions";

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const money = (c: number | null) => (c == null ? "" : `$${(c / 100).toLocaleString()}`);

export function CommentImport({ templateId }: { templateId: string }) {
  return (
    <CsvImport
      map={(rows) => { const m = mapComments(rows); return { rows: m.comments, skipped: m.skipped, found: m.found }; }}
      columns={[
        ["Section / item", (c) => <><div className="font-medium">{c.section}</div><div className="text-xs text-slate-500">{c.item}</div></>],
        ["Title", (c) => c.title],
        ["Comment", (c) => <span className="line-clamp-2">{c.body}</span>],
        ["Severity", (c) => c.severity],
        ["Cost", (c) => (c.cost_low_cents != null || c.cost_high_cents != null ? `${money(c.cost_low_cents)}–${money(c.cost_high_cents)}` : "")],
      ]}
      run={(json, dry) => importComments(templateId, json, dry)}
      summary={(r, dry) => `${plural(r.comments, "comment")} ${dry ? "will be added" : "added"}${r.sections ? `, ${plural(r.sections, "new section")}` : ""}${r.items ? `, ${plural(r.items, "new item")}` : ""}${r.duplicates ? `, ${r.duplicates} already in the library` : ""}.`}
      done={<LinkButton href={`/templates/${templateId}`} variant="secondary">Back to template</LinkButton>}
    />
  );
}
