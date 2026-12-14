"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { href: "/dashboard", label: "Today" },
  { href: "/calendar", label: "Calendar" },
  { href: "/inspections", label: "Inspections" },
  { href: "/contacts", label: "Clients & agents" },
  { href: "/agencies", label: "Agencies" },
  { href: "/reports", label: "Reports", office: true },
  { href: "/services", label: "Services & pricing", office: true },
  { href: "/templates", label: "Templates", office: true },
  { href: "/settings", label: "Settings", office: true },
];

export function Nav({ isOffice }: { isOffice: boolean }) {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto md:flex-col">
      {items.filter((i) => !i.office || isOffice).map((i) => {
        const active = path === i.href || path.startsWith(i.href + "/");
        return (
          <Link key={i.href} href={i.href}
            className={`whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium ${active ? "bg-slate-800 text-white" : "text-slate-300 hover:bg-slate-800/60 hover:text-white"}`}>
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
