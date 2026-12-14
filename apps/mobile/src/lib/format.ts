export const address = (p: { street?: string | null; unit?: string | null; city?: string | null; state_code?: string | null; postal_code?: string | null } | null | undefined) =>
  p ? [p.unit ? `${p.street} ${p.unit}` : p.street, p.city, `${p.state_code ?? ""} ${p.postal_code ?? ""}`.trim()].filter(Boolean).join(", ") : "";

export const when = (iso: string | null, timeZone?: string | null) =>
  iso ? new Intl.DateTimeFormat("en-US", { timeZone: timeZone ?? undefined, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso)) : "Unscheduled";

export const dayKey = (iso: string, timeZone?: string | null) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: timeZone ?? undefined, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
