export { formatCents } from "@his/shared";

export function fullName(c: { first_name: string; last_name: string } | null | undefined) {
  if (!c) return "";
  return `${c.first_name} ${c.last_name}`.trim() || "(no name)";
}

export function formatAddress(p: { street: string; unit?: string | null; city: string; state_code: string; postal_code: string } | null | undefined) {
  if (!p) return "";
  const line1 = p.unit ? `${p.street} ${p.unit}` : p.street;
  return [line1, p.city, `${p.state_code} ${p.postal_code}`.trim()].filter(Boolean).join(", ");
}

export function formatDateTime(iso: string | null | undefined, timeZone: string) {
  if (!iso) return "Unscheduled";
  return new Intl.DateTimeFormat("en-US", {
    timeZone, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  }).format(new Date(iso));
}

export function formatTime(iso: string, timeZone: string) {
  return new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

export function centsFromDollars(v: FormDataEntryValue | null): number {
  const n = Number(String(v ?? "").replace(/[$,\s]/g, ""));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

export function str(v: FormDataEntryValue | null): string | null {
  const s = String(v ?? "").trim();
  return s === "" ? null : s;
}

export function int(v: FormDataEntryValue | null): number | null {
  const s = String(v ?? "").replace(/,/g, "").trim();
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n) : null;
}

export const STATUS_LABEL: Record<string, string> = {
  requested: "Requested",
  confirmed: "Confirmed",
  in_progress: "In progress",
  completed: "Completed",
  published: "Published",
  cancelled: "Cancelled",
};

export const STATUS_STYLE: Record<string, string> = {
  requested: "bg-amber-100 text-amber-800",
  confirmed: "bg-blue-100 text-blue-800",
  in_progress: "bg-violet-100 text-violet-800",
  completed: "bg-slate-200 text-slate-800",
  published: "bg-emerald-100 text-emerald-800",
  cancelled: "bg-rose-100 text-rose-800",
};
