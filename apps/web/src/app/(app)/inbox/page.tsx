import Link from "next/link";
import { requireOffice } from "@/lib/session";
import { Card, Empty, PageHeader } from "@/components/ui";
import { formatAddress, formatDateTime, fullName } from "@/lib/format";
import { MessageComposer, type Template } from "@/components/message-composer";
import { smsConfigured } from "@/lib/messaging";
import { MessageThread, type ThreadMessage } from "@/components/message-thread";
import { MarkRead } from "./mark-read";

export const metadata = { title: "Inbox" };

/** Texts clients and agents sent back, newest first, one conversation per person. */
export default async function InboxPage() {
  const { supabase, company } = await requireOffice();
  const tz = company.timezone;
  const [{ data: inbound }, { data: templates }] = await Promise.all([
    supabase.from("messages").select("id, body, from_address, created_at, read_at, inspection_id, contact_id, contacts(id, first_name, last_name, phone, sms_opt_in), inspections(id, number, properties(street, unit, city, state_code, postal_code))")
      .eq("direction", "inbound").order("created_at", { ascending: false }).limit(300),
    supabase.from("message_templates").select("id, name, channel, subject, body").eq("channel", "sms").order("name"),
  ]);
  // One row per sender, with their latest messages.
  const threads = new Map<string, NonNullable<typeof inbound>>();
  for (const m of inbound ?? []) {
    const k = m.contact_id ?? (m.from_address ?? "").replace(/\D/g, "").slice(-10);
    threads.set(k, [...(threads.get(k) ?? []), m]);
  }
  const unreadIds = (inbound ?? []).filter((m) => !m.read_at).map((m) => m.id);
  // Our side of each conversation: texts sent to the same people.
  const contactIds = [...new Set((inbound ?? []).map((m) => m.contact_id).filter((x): x is string => !!x))];
  const { data: sent } = contactIds.length
    ? await supabase.from("messages").select("id, direction, channel, to_address, from_address, subject, body, status, send_at, sent_at, created_at, error, automation_id, contact_id")
      .eq("direction", "outbound").eq("channel", "sms").in("contact_id", contactIds).neq("status", "cancelled").order("created_at", { ascending: false }).limit(500)
    : { data: [] };
  const unreadSet = new Set(unreadIds);

  return (
    <>
      <PageHeader title="Inbox" subtitle="Texts from clients and agents. Email replies go to your company email." />
      <MarkRead ids={unreadIds} />
      {!smsConfigured() && <p className="mb-4 rounded-md bg-amber-50 p-3 text-sm text-amber-900">Texting isn&apos;t set up yet. Once Twilio is connected, replies to your texts show up here (see the go-live guide).</p>}
      {threads.size === 0 ? <Empty>No texts yet.</Empty> : (
        <div className="space-y-4">
          {[...threads.entries()].map(([k, ms]) => {
            const latest = ms[0]!;
            const c = latest.contacts;
            const job = ms.find((m) => m.inspections)?.inspections;
            return (
              <Card key={k} title={<span className={ms.some((m) => !m.read_at) ? "font-bold" : ""}>{c ? <Link className="hover:underline" href={`/contacts/${c.id}`}>{fullName(c)}</Link> : latest.from_address}</span>}
                actions={job ? <Link className="text-sm text-slate-600 hover:underline" href={`/inspections/${job.id}`}>#{job.number} · {formatAddress(job.properties)}</Link> : undefined}>
                {(() => {
                  const theirs = ms.slice(0, 10).map((m) => ({ ...m, direction: "inbound", channel: "sms", to_address: "", subject: null, status: "received", send_at: m.created_at, sent_at: null, error: null, automation_id: null }));
                  const oldest = theirs.at(-1)!.created_at;
                  const ours = (sent ?? []).filter((m) => c && m.contact_id === c.id && m.created_at >= oldest);
                  const chat = [...theirs, ...ours].sort((a, b) => a.created_at.localeCompare(b.created_at)) as ThreadMessage[];
                  return <div className="mb-3 flex max-h-96 flex-col-reverse overflow-y-auto"><MessageThread messages={chat} tz={tz} unread={unreadSet} /></div>;
                })()}
                <MessageComposer compact defaultChannel="sms" templates={(templates ?? []) as Template[]} inspectionId={job?.id ?? null}
                  recipients={[{ key: k, label: c ? fullName(c) : latest.from_address ?? "", contactId: c?.id ?? null, phone: c?.phone ?? latest.from_address, smsOptIn: c?.sms_opt_in }]} />
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
