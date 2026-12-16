import Link from "next/link";
import { formatAddress, formatTime } from "@/lib/format";
import { localDate, weekdayOf } from "@his/shared";

type Job = {
  id: string; status: string; scheduled_start: string | null;
  properties: { street: string; unit: string | null; city: string; state_code: string; postal_code: string } | null;
  inspection_inspectors: { member_id: string; company_members: { display_name: string; color: string } | null }[];
};

function addDays(date: string, n: number) {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Six-week month grid starting on Monday; each day lists its jobs. */
export function MonthView({ month, jobs, tz, weekHref }: { month: string; jobs: Job[]; tz: string; weekHref: (day: string) => string }) {
  const first = `${month}-01`;
  const start = addDays(first, -((weekdayOf(first) + 6) % 7));
  const days = Array.from({ length: 42 }, (_, k) => addDays(start, k));
  const today = localDate(new Date(), tz);
  const byDay = new Map<string, Job[]>();
  for (const j of jobs) {
    if (!j.scheduled_start) continue;
    const d = localDate(new Date(j.scheduled_start), tz);
    byDay.set(d, [...(byDay.get(d) ?? []), j]);
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <div className="grid min-w-[48rem] grid-cols-7">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="border-b border-slate-200 px-2 py-1.5 text-center text-xs font-medium text-slate-500">{d}</div>)}
        {days.map((d) => {
          const list = (byDay.get(d) ?? []).sort((a, b) => a.scheduled_start!.localeCompare(b.scheduled_start!));
          const inMonth = d.startsWith(month);
          return (
            <div key={d} className={`min-h-28 border-b border-l border-slate-100 p-1.5 ${inMonth ? "" : "bg-slate-50"}`}>
              <Link href={weekHref(d)} className={`inline-block rounded px-1 text-xs font-medium ${d === today ? "bg-blue-600 text-white" : inMonth ? "text-slate-700 hover:bg-slate-100" : "text-slate-400"}`}>{Number(d.slice(8))}</Link>
              <ul className="mt-1 space-y-0.5">
                {list.slice(0, 4).map((j) => (
                  <li key={j.id}>
                    <Link href={`/inspections/${j.id}`} className={`flex items-center gap-1 truncate rounded px-1 text-[11px] hover:bg-slate-100 ${j.status === "requested" ? "bg-amber-50" : ""}`}>
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: j.inspection_inspectors[0]?.company_members?.color ?? "#94a3b8" }} />
                      <span className="font-medium">{formatTime(j.scheduled_start!, tz).replace(":00", "").replace(" ", "").toLowerCase()}</span>
                      <span className="truncate">{formatAddress(j.properties).split(",")[0]}</span>
                    </Link>
                  </li>
                ))}
                {list.length > 4 && <li><Link href={weekHref(d)} className="px-1 text-[11px] text-slate-500 hover:underline">+{list.length - 4} more</Link></li>}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
