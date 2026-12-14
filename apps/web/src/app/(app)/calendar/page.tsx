import Link from "next/link";
import { getContext } from "@/lib/session";
import { LinkButton, PageHeader } from "@/components/ui";
import { formatAddress, formatTime, fullName } from "@/lib/format";
import { localDate, weekdayOf, zonedToUtc } from "@his/shared";
import { RescheduleBoard } from "./reschedule-board";

export const metadata = { title: "Calendar" };

const START_HOUR = 6;
const END_HOUR = 20;
const HOUR_PX = 56;

function addDays(date: string, n: number) {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  const sp = await searchParams;
  const { supabase, company, isOffice } = await getContext();
  const tz = company.timezone;
  const anchor = typeof sp.week === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.week) ? sp.week : localDate(new Date(), tz);
  const monday = addDays(anchor, -((weekdayOf(anchor) + 6) % 7));
  const days = Array.from({ length: 7 }, (_, k) => addDays(monday, k));
  const from = zonedToUtc(days[0]!, "00:00", tz);
  const to = zonedToUtc(addDays(monday, 7), "00:00", tz);
  const memberFilter = typeof sp.member === "string" ? sp.member : "";

  const [{ data: jobs }, { data: members }, { data: off }] = await Promise.all([
    supabase.from("inspections").select(`id, status, scheduled_start, scheduled_end,
      properties(street, unit, city, state_code, postal_code),
      inspection_contacts(role, contacts(first_name, last_name)),
      inspection_inspectors(member_id, company_members(display_name, color))`)
      .neq("status", "cancelled").gte("scheduled_start", from.toISOString()).lt("scheduled_start", to.toISOString()),
    supabase.from("company_members").select("id, display_name, color").eq("is_active", true).neq("role", "office").order("display_name"),
    supabase.from("time_off").select("member_id, starts_at, ends_at, reason").lt("starts_at", to.toISOString()).gt("ends_at", from.toISOString()),
  ]);

  const visible = (jobs ?? []).filter((j) => !memberFilter || j.inspection_inspectors.some((a) => a.member_id === memberFilter));
  const hours = Array.from({ length: END_HOUR - START_HOUR }, (_, k) => START_HOUR + k);
  const today = localDate(new Date(), tz);

  const minutesIntoDay = (iso: string) => {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso)).split(":");
    return Number(parts[0]) * 60 + Number(parts[1]);
  };
  const title = `${new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(days[0]! + "T00:00:00Z"))} – ${new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(days[6]! + "T00:00:00Z"))}`;
  const q = (week: string, member = memberFilter) => `/calendar?week=${week}${member ? `&member=${member}` : ""}`;

  return (
    <>
      <PageHeader
        title="Calendar"
        subtitle={title}
        actions={<>
          <LinkButton variant="secondary" href={q(addDays(monday, -7))}>←</LinkButton>
          <LinkButton variant="secondary" href={q(today)}>This week</LinkButton>
          <LinkButton variant="secondary" href={q(addDays(monday, 7))}>→</LinkButton>
        </>}
      />
      <div className="mb-3 flex flex-wrap gap-2 text-sm">
        <Link href={q(monday, "")} className={`rounded-full px-3 py-1 ${!memberFilter ? "bg-slate-900 text-white" : "bg-white ring-1 ring-slate-200"}`}>Everyone</Link>
        {(members ?? []).map((m) => (
          <Link key={m.id} href={q(monday, m.id)} className={`flex items-center gap-1.5 rounded-full px-3 py-1 ${memberFilter === m.id ? "bg-slate-900 text-white" : "bg-white ring-1 ring-slate-200"}`}>
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: m.color }} />{m.display_name}
          </Link>
        ))}
      </div>
      <RescheduleBoard hourPx={HOUR_PX} memberId={memberFilter || undefined}>
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <div className="grid min-w-[56rem]" style={{ gridTemplateColumns: "3.5rem repeat(7, 1fr)" }}>
          <div />
          {days.map((d) => (
            <div key={d} className={`border-b border-l border-slate-200 px-2 py-2 text-center text-xs font-medium ${d === today ? "bg-blue-50 text-blue-800" : "text-slate-600"}`}>
              {new Intl.DateTimeFormat("en-US", { weekday: "short", month: "numeric", day: "numeric", timeZone: "UTC" }).format(new Date(d + "T00:00:00Z"))}
            </div>
          ))}
          <div className="relative">
            {hours.map((h) => (
              <div key={h} style={{ height: HOUR_PX }} className="pr-1 text-right text-[10px] text-slate-400">{h % 12 || 12}{h < 12 ? "a" : "p"}</div>
            ))}
          </div>
          {days.map((d) => {
            const dayJobs = visible.filter((j) => j.scheduled_start && localDate(new Date(j.scheduled_start), tz) === d);
            const dayOff = (off ?? []).filter((t) => (!memberFilter || t.member_id === memberFilter) && localDate(new Date(t.starts_at), tz) <= d && localDate(new Date(t.ends_at), tz) >= d);
            return (
              <div key={d} className="relative border-l border-slate-200" style={{ height: hours.length * HOUR_PX }}>
                {hours.map((h) => (
                  isOffice
                    ? <Link key={h} data-date={d} data-hour={h} draggable={false} href={`/inspections/new?date=${d}&time=${String(h).padStart(2, "0")}:00`} className="block border-b border-slate-100 hover:bg-slate-50" style={{ height: HOUR_PX }} aria-label={`Book ${d} ${h}:00`} />
                    : <div key={h} className="border-b border-slate-100" style={{ height: HOUR_PX }} />
                ))}
                {dayOff.length > 0 && <div className="absolute inset-x-0 top-0 bg-slate-100/80 px-1 py-0.5 text-[10px] text-slate-500">Time off</div>}
                {dayJobs.map((j) => {
                  const top = ((minutesIntoDay(j.scheduled_start!) - START_HOUR * 60) / 60) * HOUR_PX;
                  const len = j.scheduled_end ? (+new Date(j.scheduled_end) - +new Date(j.scheduled_start!)) / 3_600_000 : 3;
                  const who = j.inspection_inspectors[0]?.company_members;
                  const client = j.inspection_contacts.find((c) => c.role === "client")?.contacts;
                  return (
                    <Link key={j.id} href={`/inspections/${j.id}`} data-job-id={j.id}
                      draggable={isOffice && !["completed", "published"].includes(j.status)}
                      className={`absolute inset-x-1 overflow-hidden rounded-md border-l-4 px-1.5 py-1 text-[11px] leading-tight shadow-sm hover:z-10 hover:shadow ${j.status === "requested" ? "bg-amber-50" : "bg-white"}`}
                      style={{ top: Math.max(top, 0), height: Math.max(len * HOUR_PX - 2, 24), borderColor: who?.color ?? "#94a3b8" }}>
                      <p className="font-semibold">{formatTime(j.scheduled_start!, tz)}{j.status === "requested" && " · request"}</p>
                      <p className="truncate">{formatAddress(j.properties).split(",")[0]}</p>
                      <p className="truncate text-slate-500">{fullName(client)}</p>
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      </RescheduleBoard>
      {isOffice && <p className="mt-2 text-xs text-slate-500">Click an empty hour to book it. Drag an inspection to move it.</p>}
    </>
  );
}
