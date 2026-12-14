import Link from "next/link";
import { Badge } from "@/components/ui";
import { formatAddress, formatCents, formatDateTime, fullName, STATUS_LABEL, STATUS_STYLE } from "@/lib/format";

export type InspectionListItem = {
  id: string;
  number: number;
  status: string;
  scheduled_start: string | null;
  total_cents: number;
  properties: { street: string; unit: string | null; city: string; state_code: string; postal_code: string } | null;
  inspection_contacts: { role: string; contacts: { id: string; first_name: string; last_name: string } | null }[];
  inspection_inspectors: { company_members: { display_name: string; color: string } | null }[];
  inspection_services: { name: string }[];
};

export function InspectionRow({ i, timeZone }: { i: InspectionListItem; timeZone: string }) {
  const client = i.inspection_contacts.find((c) => c.role === "client")?.contacts;
  const inspector = i.inspection_inspectors[0]?.company_members;
  return (
    <Link href={`/inspections/${i.id}`} className="flex flex-wrap items-center gap-x-6 gap-y-1 px-4 py-3 hover:bg-slate-50">
      <div className="w-40 shrink-0 text-sm font-medium text-slate-900">{formatDateTime(i.scheduled_start, timeZone)}</div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-slate-900">{formatAddress(i.properties)}</p>
        <p className="truncate text-xs text-slate-500">
          #{i.number} · {fullName(client)} · {i.inspection_services.map((s) => s.name).join(", ") || "No services"}
        </p>
      </div>
      <div className="flex items-center gap-3">
        {inspector && (
          <span className="flex items-center gap-1.5 text-xs text-slate-600">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: inspector.color }} />
            {inspector.display_name}
          </span>
        )}
        <span className="w-20 text-right text-sm tabular-nums text-slate-700">{formatCents(i.total_cents)}</span>
        <Badge className={STATUS_STYLE[i.status]}>{STATUS_LABEL[i.status]}</Badge>
      </div>
    </Link>
  );
}
