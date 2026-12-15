import { AnnotatedPhoto } from "@/components/annotated-photo";
import type { ReportData } from "@/lib/report-data";
import { formatAddress, formatCents, formatDateTime, fullName } from "@/lib/format";
import { brandColor, logoUrl } from "@/lib/branding";
import { REINSPECT_ORDER, REINSPECT_STATUS, reinspectCounts, type ReinspectStatus } from "@his/shared";

const SEV: Record<string, { label: string; cls: string; order: number }> = {
  safety: { label: "Safety", cls: "bg-red-600 text-white", order: 0 },
  deficiency: { label: "Deficiency", cls: "bg-rose-100 text-rose-800", order: 1 },
  recommendation: { label: "Recommendation", cls: "bg-amber-100 text-amber-800", order: 2 },
  maintenance: { label: "Maintenance", cls: "bg-sky-100 text-sky-800", order: 3 },
  info: { label: "Info", cls: "bg-slate-100 text-slate-700", order: 4 },
};
const REINSPECT_CLS: Record<string, string> = { repaired: "bg-emerald-100 text-emerald-800", partially_repaired: "bg-amber-100 text-amber-800", not_repaired: "bg-rose-600 text-white", not_accessible: "bg-slate-200 text-slate-700" };
const RATING: Record<string, string> = { inspected: "Inspected", not_inspected: "Not inspected", not_present: "Not present", deficient: "Deficient" };

export function ReportView({ data, print, summaryOnly }: { data: ReportData; print?: boolean; summaryOnly?: boolean }) {
  const { inspection: i, report, sections, items, comments, media } = data;
  const c = i.companies!;
  const tz = c.timezone;
  const client = i.inspection_contacts.find((x) => x.role === "client")?.contacts;
  const inspector = i.inspection_inspectors[0]?.company_members;
  const cover = media.find((m) => m.kind === "photo");
  const summary = comments.filter((x) => x.in_summary || x.severity === "safety" || x.severity === "deficiency")
    .sort((a, b) => (SEV[a.severity]?.order ?? 9) - (SEV[b.severity]?.order ?? 9));
  const itemName = (id: string) => items.find((x) => x.id === id)?.name ?? "";
  const sectionOf = (itemId: string) => sections.find((s) => s.id === items.find((x) => x.id === itemId)?.section_id)?.name ?? "";
  const cost = (lo: number | null, hi: number | null) => (lo != null && hi != null ? `${formatCents(lo).replace(".00", "")}–${formatCents(hi).replace(".00", "")}` : null);

  return (
    <article className={`mx-auto bg-white text-slate-900 ${print ? "max-w-none" : "max-w-4xl shadow-sm sm:my-8 sm:rounded-xl"}`}>
      <header className="border-b border-t-8 border-b-slate-200 p-8 [break-after:page]" style={{ borderTopColor: brandColor(c.brand_color) }}>
        {logoUrl(c.logo_path)
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={logoUrl(c.logo_path)!} alt={c.name} className="h-14 max-w-64 object-contain" />
          : <p className="text-sm font-medium uppercase tracking-wide" style={{ color: brandColor(c.brand_color) }}>{c.name}</p>}
        <h1 className="mt-2 text-3xl font-semibold">{report.title}</h1>
        <p className="mt-1 text-xl">{formatAddress(i.properties)}</p>
        {cover?.url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover.url} alt="" className="mt-6 max-h-96 w-full rounded-lg object-cover" />
        )}
        <dl className="mt-6 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <div><dt className="text-slate-500">Inspection date</dt><dd className="font-medium">{formatDateTime(i.scheduled_start, tz)}</dd></div>
          <div><dt className="text-slate-500">Client</dt><dd className="font-medium">{fullName(client)}</dd></div>
          <div><dt className="text-slate-500">Inspector</dt><dd className="font-medium">{inspector?.display_name}{inspector?.license_number ? ` (Lic. ${inspector.license_number})` : ""}</dd></div>
          <div><dt className="text-slate-500">Report</dt><dd className="font-medium">#{i.number} · v{report.version}</dd></div>
        </dl>
      </header>

      <section className="border-b border-slate-200 p-8 [break-after:page]">
        <h2 className="mb-4 text-xl font-semibold">Summary</h2>
        {report.summary_note && (
          <div className="mb-6 space-y-1 rounded-lg bg-slate-50 p-4 text-sm leading-relaxed text-slate-800">
            {report.summary_note.split("\n").map((line, k) => line.trim() ? <p key={k} className={/:$/.test(line.trim()) ? "pt-2 font-semibold" : line.startsWith("•") ? "pl-3 -indent-3" : ""}>{line}</p> : null)}
          </div>
        )}
        {i.reinspection_of ? <ReinspectSummary items={items} /> : <>
        {summary.length > 0 && report.summary_note && <h3 className="mb-3 font-semibold">Significant items</h3>}
        {summary.length === 0 ? <p className="text-sm text-slate-600">No significant items were noted.</p> : (
          <ol className="space-y-3">
            {summary.map((s) => (
              <li key={s.id} className="flex gap-3 text-sm [break-inside:avoid]">
                <span className={`h-fit shrink-0 rounded px-2 py-0.5 text-xs font-medium ${SEV[s.severity]?.cls}`}>{SEV[s.severity]?.label}</span>
                <div>
                  <p className="font-medium">{sectionOf(s.report_item_id)} › {itemName(s.report_item_id)}: {s.title}{s.location ? ` (${s.location})` : ""}</p>
                  <p className="text-slate-600">{s.body}</p>
                  {cost(s.cost_low_cents, s.cost_high_cents) && <p className="text-xs text-slate-500">Typical repair cost: {cost(s.cost_low_cents, s.cost_high_cents)}</p>}
                </div>
              </li>
            ))}
          </ol>
        )}
        </>}
        {data.attachments.length > 0 && (
          <div className="mt-6 text-sm [break-inside:avoid]">
            <h3 className="mb-1 font-semibold">Attachments</h3>
            <p className="text-slate-500">These files come with this report. Open them from the online report.</p>
            <ul className="mt-1 list-disc pl-5">{data.attachments.map((a) => <li key={a.id}>{a.name}</li>)}</ul>
          </div>
        )}
      </section>

      {!summaryOnly && sections.map((sec) => (
        <section key={sec.id} className="border-b border-slate-200 p-8">
          <h2 className="text-xl font-semibold">{sec.name}</h2>
          {sec.description && <p className="mt-1 text-xs text-slate-500">{sec.description}</p>}
          <div className="mt-4 space-y-6">
            {items.filter((it) => it.section_id === sec.id).map((it) => {
              const its = comments.filter((x) => x.report_item_id === it.id);
              const photos = media.filter((m) => m.report_item_id === it.id && m.url);
              const info = Object.entries((it.info_values ?? {}) as Record<string, string>).filter(([, v]) => v);
              return (
                <div key={it.id} id={`item-${it.id}`} className="scroll-mt-14 [break-inside:avoid-page]">
                  <div className="flex items-baseline justify-between gap-3 border-b border-slate-100 pb-1">
                    <h3 className="font-semibold">{it.name}</h3>
                    {it.reference
                      ? <span className={`rounded px-2 py-0.5 text-xs font-medium ${it.reinspect_status ? REINSPECT_CLS[it.reinspect_status] : "bg-slate-100 text-slate-500"}`}>{it.reinspect_status ? REINSPECT_STATUS[it.reinspect_status as ReinspectStatus].label : "Not marked"}</span>
                      : <span className={`text-xs ${it.rating === "deficient" ? "font-semibold text-rose-700" : "text-slate-500"}`}>{it.rating ? RATING[it.rating] : "Not rated"}</span>}
                  </div>
                  {it.reference && <p className="mt-1 whitespace-pre-line text-xs text-slate-500"><span className="font-medium">Original finding:</span> {it.reference}</p>}
                  {info.length > 0 && <p className="mt-1 text-sm text-slate-600">{info.map(([k, v]) => `${k}: ${v}`).join(" · ")}</p>}
                  {it.notes && <p className="mt-1 text-sm text-slate-600">{it.notes}</p>}
                  {its.map((x) => (
                    <div key={x.id} className="mt-2 text-sm [break-inside:avoid]">
                      <p><span className={`mr-2 rounded px-1.5 py-0.5 text-xs font-medium ${SEV[x.severity]?.cls}`}>{SEV[x.severity]?.label}</span><strong>{x.title}</strong>{x.location ? ` (${x.location})` : ""}</p>
                      <p className="mt-1 text-slate-700">{x.body}</p>
                      {photos.filter((p) => p.item_comment_id === x.id).length > 0 && <Photos photos={photos.filter((p) => p.item_comment_id === x.id)} />}
                    </div>
                  ))}
                  {photos.filter((p) => !p.item_comment_id).length > 0 && <Photos photos={photos.filter((p) => !p.item_comment_id)} />}
                </div>
              );
            })}
          </div>
        </section>
      ))}

      <footer className="p-8 text-xs text-slate-500">
        This report reflects the visual condition of readily accessible systems and components on the date of inspection, in accordance with the applicable standards of practice. It is not a warranty or guarantee.
        <br />{c.name}{c.license_number ? ` · License ${c.license_number}` : ""}{c.phone ? ` · ${c.phone}` : ""}{c.email ? ` · ${c.email}` : ""}
      </footer>
    </article>
  );
}

function Photos({ photos }: { photos: { id: string; url: string | null; kind: string; caption: string | null; annotations: unknown }[] }) {
  return (
    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
      {photos.map((p) => p.kind === "video"
        ? <video key={p.id} src={p.url!} controls className="aspect-[4/3] w-full rounded object-cover print:hidden" />
        : <figure key={p.id} className="[break-inside:avoid]"><AnnotatedPhoto url={p.url!} annotations={p.annotations} alt={p.caption ?? ""} />{p.caption && <figcaption className="text-xs text-slate-500">{p.caption}</figcaption>}</figure>)}
    </div>
  );
}

function ReinspectSummary({ items }: { items: ReportData["items"] }) {
  const counts = reinspectCounts(items);
  const open = items.filter((x) => x.reference && x.reinspect_status !== "repaired")
    .sort((a, b) => REINSPECT_ORDER.indexOf(a.reinspect_status as ReinspectStatus) - REINSPECT_ORDER.indexOf(b.reinspect_status as ReinspectStatus));
  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        {REINSPECT_ORDER.map((k) => <span key={k} className={`rounded px-2 py-1 font-medium ${REINSPECT_CLS[k]}`}>{REINSPECT_STATUS[k].label}: {counts[k]}</span>)}
        {counts.unmarked > 0 && <span className="rounded bg-slate-100 px-2 py-1 text-slate-600">Not marked: {counts.unmarked}</span>}
      </div>
      {open.length === 0 ? <p className="text-sm text-slate-600">Every item rechecked was found repaired.</p> : (
        <>
          <h3 className="mb-2 font-semibold">Still open</h3>
          <ul className="space-y-1 text-sm">
            {open.map((x) => <li key={x.id}><span className={`mr-2 rounded px-1.5 py-0.5 text-xs font-medium ${x.reinspect_status ? REINSPECT_CLS[x.reinspect_status] : "bg-slate-100"}`}>{x.reinspect_status ? REINSPECT_STATUS[x.reinspect_status as ReinspectStatus].label : "Not marked"}</span>{x.name}</li>)}
          </ul>
        </>
      )}
    </div>
  );
}
