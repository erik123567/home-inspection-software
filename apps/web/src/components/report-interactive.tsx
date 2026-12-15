"use client";
import { useEffect, useMemo, useState } from "react";
import { AnnotatedPhoto } from "@/components/annotated-photo";
import type { ReportData } from "@/lib/report-data";
import { formatAddress, formatCents, formatDateTime, fullName } from "@/lib/format";
import { brandColor, logoUrl } from "@/lib/branding";
import { REINSPECT_ORDER, REINSPECT_STATUS, reinspectCounts, type ReinspectStatus } from "@his/shared";

const SEV: Record<string, { label: string; plural: string; cls: string; dot: string; order: number }> = {
  safety: { label: "Safety", plural: "Safety concerns", cls: "bg-red-600 text-white", dot: "bg-red-600", order: 0 },
  deficiency: { label: "Deficiency", plural: "Deficiencies", cls: "bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200", dot: "bg-rose-500", order: 1 },
  recommendation: { label: "Recommendation", plural: "Further evaluation", cls: "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200", dot: "bg-amber-500", order: 2 },
  maintenance: { label: "Maintenance", plural: "Maintenance items", cls: "bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-200", dot: "bg-sky-500", order: 3 },
  info: { label: "Info", plural: "Informational", cls: "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200", dot: "bg-slate-400", order: 4 },
};
const RATING: Record<string, string> = { inspected: "Inspected", not_inspected: "Not inspected", not_present: "Not present", deficient: "Deficient" };

type Comment = ReportData["comments"][number];
type Photo = ReportData["media"][number];

/** Interactive web report: filters, section sidebar, finding cards, gallery, dark mode, repair-list picks. The PDF keeps using ReportView. */
export function InteractiveReport({ data, pdfHref, summaryPdfHref, repairsHref, notice, children }: {
  data: ReportData;
  pdfHref: string;
  summaryPdfHref: string;
  repairsHref?: string;
  notice?: string;
  children?: React.ReactNode;
}) {
  const { inspection: i, report, sections, items, comments, media } = data;
  const c = i.companies!;
  const tz = c.timezone;
  const contact = (role: string) => i.inspection_contacts.filter((x) => x.role === role).map((x) => x.contacts).filter(Boolean);
  const inspector = i.inspection_inspectors[0]?.company_members;
  const photos = media.filter((m) => m.url);
  const cover = photos.find((m) => m.kind === "photo");
  const draftKey = `his-repairs-${i.id}`;
  const logo = logoUrl(c.logo_path);
  const brand = brandColor(c.brand_color);

  const [filter, setFilter] = useState<string>("all");
  const [view, setView] = useState<"report" | "gallery">("report");
  const [dark, setDark] = useState(false);
  const [open, setOpen] = useState<Comment | null>(null);
  const [picks, setPicks] = useState<string[]>([]);
  const [navOpen, setNavOpen] = useState(true);

  useEffect(() => {
    // Read saved preferences after hydration so server and client markup match.
    /* eslint-disable react-hooks/set-state-in-effect */
    setDark(localStorage.getItem("his-report-dark") === "1");
    setNavOpen(window.innerWidth >= 1024);
    try { setPicks(JSON.parse(localStorage.getItem(draftKey) ?? "[]")); } catch { /* ignore */ }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [draftKey]);
  const toggleDark = () => setDark((d) => { localStorage.setItem("his-report-dark", d ? "0" : "1"); return !d; });
  const togglePick = (id: string) => setPicks((p) => {
    const next = p.includes(id) ? p.filter((x) => x !== id) : [...p, id];
    localStorage.setItem(draftKey, JSON.stringify(next));
    return next;
  });

  const itemOf = useMemo(() => Object.fromEntries(items.map((x) => [x.id, x])), [items]);
  const sectionName = (itemId: string) => sections.find((s) => s.id === itemOf[itemId]?.section_id)?.name ?? "";
  const photosOf = (cm: Comment) => photos.filter((p) => p.item_comment_id === cm.id);
  const counts = useMemo(() => {
    const out: Record<string, number> = { all: comments.length };
    for (const cm of comments) out[cm.severity] = (out[cm.severity] ?? 0) + 1;
    return out;
  }, [comments]);
  const shown = (cm: Comment) => filter === "all" || cm.severity === filter;
  const sectionComments = (secId: string) => comments.filter((cm) => itemOf[cm.report_item_id]?.section_id === secId)
    .sort((a, b) => (SEV[a.severity]?.order ?? 9) - (SEV[b.severity]?.order ?? 9));
  const significant = comments.filter((x) => x.in_summary || x.severity === "safety" || x.severity === "deficiency")
    .sort((a, b) => (SEV[a.severity]?.order ?? 9) - (SEV[b.severity]?.order ?? 9));
  const address = formatAddress(i.properties);
  const reinspect = c.email
    ? `mailto:${c.email}?subject=${encodeURIComponent(`Reinspection request: ${address}`)}&body=${encodeURIComponent(`Hi,\n\nWe'd like to schedule a reinspection for ${address} (report #${i.number}). The items to recheck are:\n\n`)}`
    : null;

  const card = (cm: Comment, withPath = false) => {
    const ps = photosOf(cm);
    const picked = picks.includes(cm.id);
    return (
      <div key={cm.id} className="group relative flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-left shadow-sm transition hover:shadow-md dark:border-slate-700 dark:bg-slate-800">
        <button type="button" onClick={() => setOpen(cm)} className="flex flex-1 flex-col text-left" aria-label={`Open ${cm.title}`}>
          {ps[0] ? (
            <div className="relative">
              <AnnotatedPhoto url={ps[0].url!} annotations={ps[0].annotations} alt={ps[0].caption ?? cm.title} className="aspect-[4/3] w-full object-cover" />
              {ps.length > 1 && <span className="absolute bottom-2 left-2 rounded-full bg-black/70 px-2 py-0.5 text-xs font-medium text-white">{ps.length} photos</span>}
            </div>
          ) : (
            <div className={`h-1.5 w-full ${SEV[cm.severity]?.dot}`} />
          )}
          <div className="flex flex-1 flex-col gap-1.5 p-4">
            <span className={`w-fit rounded-full px-2 py-0.5 text-xs font-medium ${SEV[cm.severity]?.cls}`}>{SEV[cm.severity]?.label}</span>
            {withPath && <p className="text-xs text-slate-500 dark:text-slate-400">{sectionName(cm.report_item_id)} › {itemOf[cm.report_item_id]?.name}</p>}
            {!withPath && <p className="text-xs text-slate-500 dark:text-slate-400">{itemOf[cm.report_item_id]?.name}{cm.location ? ` · ${cm.location}` : ""}</p>}
            <h4 className="font-semibold leading-snug">{cm.title}</h4>
            <p className="line-clamp-3 text-sm text-slate-600 dark:text-slate-300">{cm.body}</p>
          </div>
        </button>
        {repairsHref && cm.severity !== "info" && (
          <button type="button" onClick={() => togglePick(cm.id)} title={picked ? "Remove from repair list" : "Add to repair list"}
            aria-label={picked ? `Remove ${cm.title} from repair list` : `Add ${cm.title} to repair list`} aria-pressed={picked}
            className={`absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full text-lg font-semibold shadow ${picked ? "bg-emerald-600 text-white" : "bg-white/90 text-slate-900 hover:bg-white"}`}>
            {picked ? "✓" : "+"}
          </button>
        )}
      </div>
    );
  };

  return (
    <div className={dark ? "dark" : ""}>
      <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-900 dark:text-slate-100">
        {notice && <div className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">{notice}</div>}

        <header className="border-b border-t-4 border-b-slate-200 bg-white dark:border-b-slate-700 dark:bg-slate-800" style={{ borderTopColor: brand }}>
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
            <div className="flex items-center gap-3">
              {logo
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={logo} alt={c.name} className="h-10 max-w-52 rounded object-contain dark:bg-white dark:p-1" />
                : <><span className="flex h-10 w-10 items-center justify-center rounded-lg text-lg font-bold text-white" style={{ backgroundColor: brand }}>{c.name.slice(0, 1)}</span>
                  <span className="font-semibold">{c.name}</span></>}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600 dark:text-slate-300">
              {c.address && <span>{c.address}</span>}
              {c.phone && <a className="hover:underline" href={`tel:${c.phone}`}>{c.phone}</a>}
              {c.email && <a className="hover:underline" href={`mailto:${c.email}`}>{c.email}</a>}
              {c.website && <a className="hover:underline" href={/^https?:/.test(c.website) ? c.website : `https://${c.website}`} target="_blank" rel="noreferrer">{c.website.replace(/^https?:\/\//, "")}</a>}
            </div>
            <div className="ml-auto flex items-center gap-2 text-sm">
              <div className="flex rounded-lg border border-slate-300 p-0.5 dark:border-slate-600" role="group" aria-label="View">
                {(["report", "gallery"] as const).map((v) => (
                  <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v}
                    className={`rounded-md px-3 py-1 capitalize ${view === v ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900" : ""}`}>{v}</button>
                ))}
              </div>
              <button type="button" onClick={toggleDark} aria-pressed={dark} className="rounded-lg border border-slate-300 px-3 py-1.5 dark:border-slate-600">{dark ? "☀︎ Light" : "☾ Dark"}</button>
            </div>
          </div>
        </header>

        <div className="mx-auto max-w-7xl px-4 py-6">
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800 md:flex">
            {cover?.url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={cover.url} alt="The home" className="h-64 w-full object-cover md:h-auto md:w-2/5" />
            )}
            <div className="flex-1 p-6">
              <p className="text-sm text-slate-500 dark:text-slate-400">{report.title} · #{i.number}</p>
              <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{address}</h1>
              <div className="mt-3 flex flex-wrap gap-2 text-sm">
                {i.properties?.square_feet != null && <Chip>{i.properties.square_feet.toLocaleString("en-US")} ft²</Chip>}
                {i.properties?.year_built != null && <Chip>Built {i.properties.year_built}</Chip>}
                {report.weather && <Chip>{report.weather}{report.temperature_f != null ? `, ${report.temperature_f}°F` : ""}</Chip>}
              </div>
              <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
                <Fact label="Inspected">{formatDateTime(i.scheduled_start, tz)}</Fact>
                {report.published_at && <Fact label="Report published">{formatDateTime(report.published_at, tz)}</Fact>}
                {inspector && <Fact label="Inspected by">
                  {inspector.display_name}{inspector.license_number ? ` (Lic. ${inspector.license_number})` : ""}
                  {inspector.email && <a className="block text-slate-500 hover:underline dark:text-slate-400" href={`mailto:${inspector.email}`}>{inspector.email}</a>}
                </Fact>}
                {([["client", "Client"], ["buyer_agent", "Buying agent"], ["listing_agent", "Selling agent"]] as const).map(([role, label]) =>
                  contact(role).map((p, k) => p && (
                    <Fact key={`${role}${k}`} label={label}>
                      {fullName(p)}
                      {p.email && <a className="block text-slate-500 hover:underline dark:text-slate-400" href={`mailto:${p.email}`}>{p.email}</a>}
                      {p.phone && <a className="block text-slate-500 hover:underline dark:text-slate-400" href={`tel:${p.phone}`}>{p.phone}</a>}
                    </Fact>
                  )))}
              </dl>
              <div className="mt-6 flex flex-wrap gap-2 text-sm print:hidden">
                <a href={pdfHref} className="rounded-lg px-4 py-2 font-medium text-white" style={{ backgroundColor: brand }}>Download PDF</a>
                <a href={summaryPdfHref} className="rounded-lg border border-slate-300 px-4 py-2 font-medium dark:border-slate-600">Summary PDF</a>
                {repairsHref && !i.reinspection_of && <a href={repairsHref} className="rounded-lg border border-slate-300 px-4 py-2 font-medium dark:border-slate-600">Repair request{picks.length ? ` (${picks.length})` : ""}</a>}
                {reinspect && <a href={reinspect} className="rounded-lg border border-slate-300 px-4 py-2 font-medium dark:border-slate-600">Request reinspection</a>}
              </div>
              {data.attachments.length > 0 && (
                <div className="mt-5">
                  <p className="text-sm text-slate-500 dark:text-slate-400">Attachments</p>
                  <ul className="mt-1 flex flex-wrap gap-2 text-sm">
                    {data.attachments.map((a) => (
                      <li key={a.id}><a href={a.url ?? undefined} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-700">📎 {a.name}</a></li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </section>

          {i.reinspection_of && view === "report" ? (
            <Reinspection data={data} photos={photos} itemsBefore={children} />
          ) : view === "gallery" ? (
            <Gallery photos={photos} comments={comments} itemOf={itemOf} sectionName={sectionName} onOpen={setOpen} />
          ) : (
            <div className="mt-6 gap-6 lg:grid lg:grid-cols-[220px_1fr]">
              <nav aria-label="Sections" className="mb-4 lg:mb-0">
                <details open={navOpen} onToggle={(e) => setNavOpen(e.currentTarget.open)} className="rounded-xl border border-slate-200 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-800 lg:sticky lg:top-4">
                  <summary className="cursor-pointer font-semibold">Sections</summary>
                  <ul className="mt-2 space-y-0.5">
                    <li><a href="#summary" className="flex justify-between rounded px-2 py-1 hover:bg-slate-100 dark:hover:bg-slate-700"><span>Report summary</span><span className="text-slate-500">{significant.length}</span></a></li>
                    {sections.map((s) => {
                      const n = sectionComments(s.id).filter(shown).length;
                      return <li key={s.id}><a href={`#sec-${s.id}`} className="flex justify-between gap-2 rounded px-2 py-1 hover:bg-slate-100 dark:hover:bg-slate-700"><span>{s.name}</span>{n > 0 && <span className="text-slate-500">{n}</span>}</a></li>;
                    })}
                  </ul>
                </details>
              </nav>

              <main className="min-w-0">
                <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Filter findings">
                  {(["all", "safety", "deficiency", "recommendation", "maintenance", "info"] as const).filter((k) => k === "all" || counts[k]).map((k) => (
                    <button key={k} type="button" onClick={() => setFilter(k)} aria-pressed={filter === k}
                      className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${filter === k ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900" : "border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800"}`}>
                      {k !== "all" && <span className={`h-2 w-2 rounded-full ${SEV[k].dot}`} />}
                      {k === "all" ? "All items" : SEV[k].plural}
                      <span className="opacity-60">{counts[k]}</span>
                    </button>
                  ))}
                </div>

                <section id="summary" className="scroll-mt-4">
                  <h2 className="text-xl font-bold">Report summary</h2>
                  {report.summary_note && (
                    <div className="mt-3 space-y-1 rounded-xl border border-slate-200 bg-white p-5 text-sm leading-relaxed dark:border-slate-700 dark:bg-slate-800">
                      {report.summary_note.split("\n").map((line, k) => line.trim() ? <p key={k} className={/:$/.test(line.trim()) ? "pt-2 font-semibold" : line.startsWith("•") ? "pl-3 -indent-3" : ""}>{line}</p> : null)}
                    </div>
                  )}
                  {significant.filter(shown).length > 0
                    ? <div className="mt-4 grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">{significant.filter(shown).map((cm) => card(cm, true))}</div>
                    : <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">No significant items{filter !== "all" ? " for this filter" : ""}.</p>}
                </section>

                {sections.map((s) => {
                  const its = items.filter((it) => it.section_id === s.id);
                  const cms = sectionComments(s.id).filter(shown);
                  if (filter !== "all" && !cms.length) return null;
                  return (
                    <section key={s.id} id={`sec-${s.id}`} className="mt-10 scroll-mt-4">
                      <div className="flex items-baseline justify-between gap-3 border-b border-slate-200 pb-2 dark:border-slate-700">
                        <h2 className="text-xl font-bold">{s.name}</h2>
                        <span className="text-sm text-slate-500">{cms.length} finding{cms.length === 1 ? "" : "s"}</span>
                      </div>
                      {filter === "all" && its.length > 0 && (
                        <details className="mt-3 rounded-xl border border-slate-200 bg-white text-sm dark:border-slate-700 dark:bg-slate-800">
                          <summary className="cursor-pointer px-4 py-2.5 font-medium">Information ({its.length} item{its.length === 1 ? "" : "s"})</summary>
                          <dl className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-700 dark:border-slate-700">
                            {its.map((it) => {
                              const info = Object.entries((it.info_values ?? {}) as Record<string, string>).filter(([, v]) => v);
                              return (
                                <div key={it.id} id={`item-${it.id}`} className="grid gap-1 px-4 py-2 sm:grid-cols-[200px_1fr]">
                                  <dt className="font-medium">{it.name}</dt>
                                  <dd className="text-slate-600 dark:text-slate-300">
                                    <span className={it.rating === "deficient" ? "font-semibold text-rose-700 dark:text-rose-300" : ""}>{it.rating ? RATING[it.rating] : "Not rated"}</span>
                                    {info.length > 0 && <> · {info.map(([k, v]) => `${k}: ${v}`).join(" · ")}</>}
                                    {it.notes && <span className="block">{it.notes}</span>}
                                  </dd>
                                </div>
                              );
                            })}
                          </dl>
                        </details>
                      )}
                      {cms.length > 0
                        ? <div className="mt-4 grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">{cms.map((cm) => card(cm))}</div>
                        : <p className="mt-3 text-sm text-slate-500">No issues noted.</p>}
                    </section>
                  );
                })}
                {children}
              </main>
            </div>
          )}

          <footer className="mt-12 text-center text-xs text-slate-500 dark:text-slate-400">
            This report reflects the visual condition of readily accessible systems and components on the date of inspection, in accordance with the applicable standards of practice. It is not a warranty or guarantee.
            <br />{c.name}{c.license_number ? ` · License ${c.license_number}` : ""}
          </footer>
        </div>

        {repairsHref && picks.length > 0 && (
          <div className="fixed bottom-20 left-4 z-20 flex sm:bottom-4 items-center gap-3 rounded-full border border-slate-200 bg-white py-1.5 pl-4 pr-1.5 text-sm shadow-lg dark:border-slate-700 dark:bg-slate-800 print:hidden">
            <span><strong>{picks.length}</strong> picked for repairs</span>
            <a href={repairsHref} className="rounded-full bg-emerald-600 px-4 py-2 font-medium text-white">Open repair request</a>
          </div>
        )}

        {open && <FindingModal cm={open} photos={photosOf(open)} path={`${sectionName(open.report_item_id)} › ${itemOf[open.report_item_id]?.name ?? ""}`}
          onClose={() => setOpen(null)} picked={picks.includes(open.id)} onPick={repairsHref && open.severity !== "info" ? () => togglePick(open.id) : undefined} />}
      </div>
    </div>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full bg-slate-100 px-3 py-1 font-medium dark:bg-slate-700">{children}</span>;
}
function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return <div><dt className="text-slate-500 dark:text-slate-400">{label}</dt><dd className="font-medium">{children}</dd></div>;
}

function Gallery({ photos, comments, itemOf, sectionName, onOpen }: {
  photos: Photo[]; comments: Comment[]; itemOf: Record<string, ReportData["items"][number]>;
  sectionName: (itemId: string) => string; onOpen: (c: Comment) => void;
}) {
  const byId = Object.fromEntries(comments.map((c) => [c.id, c]));
  const list = photos.filter((p) => p.kind === "photo");
  if (!list.length) return <p className="mt-6 text-sm text-slate-600">No photos in this report.</p>;
  return (
    <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {list.map((p) => {
        const cm = p.item_comment_id ? byId[p.item_comment_id] : undefined;
        const itemId = cm?.report_item_id ?? p.report_item_id;
        return (
          <figure key={p.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
            <button type="button" className="block w-full text-left" onClick={() => cm && onOpen(cm)} disabled={!cm}>
              <AnnotatedPhoto url={p.url!} annotations={p.annotations} alt={p.caption ?? cm?.title ?? ""} className="aspect-square w-full object-cover" />
              <figcaption className="space-y-1 p-2 text-xs">
                {cm && <span className={`inline-block rounded-full px-2 py-0.5 font-medium ${SEV[cm.severity]?.cls}`}>{SEV[cm.severity]?.label}</span>}
                <p className="font-medium">{cm?.title ?? p.caption ?? "Photo"}</p>
                {itemId && <p className="text-slate-500 dark:text-slate-400">{sectionName(itemId)} › {itemOf[itemId]?.name}</p>}
              </figcaption>
            </button>
          </figure>
        );
      })}
    </div>
  );
}

function FindingModal({ cm, photos, path, onClose, picked, onPick }: {
  cm: Comment; photos: Photo[]; path: string; onClose: () => void; picked: boolean; onPick?: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const cost = cm.cost_low_cents != null && cm.cost_high_cents != null
    ? `${formatCents(cm.cost_low_cents).replace(".00", "")}–${formatCents(cm.cost_high_cents).replace(".00", "")}` : null;
  return (
    <div className="fixed inset-0 z-30 flex items-start justify-center overflow-y-auto bg-black/60 p-4 sm:p-8" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={cm.title} className="w-full max-w-3xl rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-800" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm text-slate-500 dark:text-slate-400">{path}{cm.location ? ` · ${cm.location}` : ""}</p>
            <h3 className="mt-1 text-xl font-bold">{cm.title}</h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full px-2 text-2xl leading-none text-slate-500">×</button>
        </div>
        <span className={`mt-2 inline-block rounded-full px-2 py-0.5 text-xs font-medium ${SEV[cm.severity]?.cls}`}>{SEV[cm.severity]?.label}</span>
        <p className="mt-3 whitespace-pre-line leading-relaxed">{cm.body}</p>
        {cost && <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Typical repair cost: {cost}</p>}
        {onPick && (
          <button type="button" onClick={onPick} className={`mt-4 rounded-lg px-4 py-2 text-sm font-medium ${picked ? "bg-emerald-600 text-white" : "border border-slate-300 dark:border-slate-600"}`}>
            {picked ? "✓ On your repair list" : "+ Add to repair list"}
          </button>
        )}
        {photos.length > 0 && (
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {photos.map((p) => p.kind === "video"
              ? <video key={p.id} src={p.url!} controls className="w-full rounded-lg" />
              : <figure key={p.id}><AnnotatedPhoto url={p.url!} annotations={p.annotations} alt={p.caption ?? ""} className="w-full rounded-lg" />{p.caption && <figcaption className="mt-1 text-xs text-slate-500">{p.caption}</figcaption>}</figure>)}
          </div>
        )}
      </div>
    </div>
  );
}

const RE_CLS: Record<ReinspectStatus, string> = {
  repaired: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200",
  partially_repaired: "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200",
  not_repaired: "bg-rose-600 text-white",
  not_accessible: "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
};

/** Reinspection report: each earlier finding with its result, the inspector's new notes and photos. */
function Reinspection({ data, photos, itemsBefore }: { data: ReportData; photos: Photo[]; itemsBefore?: React.ReactNode }) {
  const { report, sections, items, comments } = data;
  const [filter, setFilter] = useState<ReinspectStatus | "all">("all");
  const counts = reinspectCounts(items);
  const shown = (it: ReportData["items"][number]) => filter === "all" || it.reinspect_status === filter;
  const label = (st: string | null) => st ? REINSPECT_STATUS[st as ReinspectStatus].label : "Not marked";
  return (
    <main className="mt-6 min-w-0">
      <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Filter items">
        {(["all", ...REINSPECT_ORDER] as const).filter((k) => k === "all" || counts[k]).map((k) => (
          <button key={k} type="button" onClick={() => setFilter(k)} aria-pressed={filter === k}
            className={`rounded-full border px-3 py-1.5 text-sm ${filter === k ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900" : "border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800"}`}>
            {k === "all" ? "All items" : REINSPECT_STATUS[k].label} <span className="opacity-60">{k === "all" ? items.filter((x) => x.reference).length : counts[k]}</span>
          </button>
        ))}
      </div>
      {report.summary_note && (
        <div className="mb-6 space-y-1 rounded-xl border border-slate-200 bg-white p-5 text-sm leading-relaxed dark:border-slate-700 dark:bg-slate-800">
          {report.summary_note.split("\n").map((line, k) => line.trim() ? <p key={k}>{line}</p> : null)}
        </div>
      )}
      {sections.map((s) => {
        const its = items.filter((it) => it.section_id === s.id && shown(it));
        if (!its.length) return null;
        return (
          <section key={s.id} className="mb-10">
            <h2 className="mb-3 border-b border-slate-200 pb-2 text-xl font-bold dark:border-slate-700">{s.name}</h2>
            <div className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {its.map((it) => {
                const ps = photos.filter((p) => p.report_item_id === it.id && p.kind === "photo");
                const notes = comments.filter((c) => c.report_item_id === it.id);
                return (
                  <article key={it.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
                    {ps[0] && (
                      <div className="relative">
                        <AnnotatedPhoto url={ps[0].url!} annotations={ps[0].annotations} alt={ps[0].caption ?? it.name} className="aspect-[4/3] w-full object-cover" />
                        {ps.length > 1 && <span className="absolute bottom-2 left-2 rounded-full bg-black/70 px-2 py-0.5 text-xs font-medium text-white">{ps.length} photos</span>}
                      </div>
                    )}
                    <div className="space-y-2 p-4">
                      <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${it.reinspect_status ? RE_CLS[it.reinspect_status as ReinspectStatus] : "bg-slate-100 text-slate-500"}`}>{label(it.reinspect_status)}</span>
                      <h3 className="font-semibold leading-snug">{it.name}</h3>
                      {it.reference && <details className="text-sm text-slate-600 dark:text-slate-300"><summary className="cursor-pointer text-xs font-medium uppercase tracking-wide text-slate-500">Original finding</summary><p className="mt-1 whitespace-pre-line">{it.reference}</p></details>}
                      {it.notes && <p className="text-sm">{it.notes}</p>}
                      {notes.map((c) => <p key={c.id} className="text-sm"><strong>{c.title}.</strong> {c.body}</p>)}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        );
      })}
      {itemsBefore}
    </main>
  );
}
