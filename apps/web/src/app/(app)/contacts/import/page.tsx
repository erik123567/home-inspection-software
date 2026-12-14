import Link from "next/link";
import { requireOffice } from "@/lib/session";
import { Card, PageHeader } from "@/components/ui";
import { ContactImport } from "./contact-import";

export const metadata = { title: "Import contacts" };

export default async function ImportContactsPage() {
  await requireOffice();
  return (
    <>
      <PageHeader title="Import clients and agents" subtitle={<Link href="/contacts" className="hover:underline">← Clients & agents</Link>} />
      <Card className="mb-6">
        <div className="space-y-2 text-sm text-slate-700">
          <p>Upload a CSV export from ISN, Spectora or any spreadsheet. The first row must have column names. Name, email, phone, agency or brokerage, license number and type are picked up automatically.</p>
          <p className="text-slate-500">In ISN: Clients or Agents list → Export. In Spectora: Contacts → Export to CSV. Contacts that already exist (same email, or same name and phone) aren&apos;t duplicated; only their blank fields are filled in.</p>
        </div>
      </Card>
      <Card><ContactImport /></Card>
    </>
  );
}
