import { formatDateTime } from "@/lib/format";

export type ThreadMessage = {
  id: string; direction: string; channel: string; to_address: string; from_address: string | null; subject: string | null;
  body: string; status: string; send_at: string; sent_at: string | null; created_at: string; error: string | null; automation_id: string | null;
};

/** Messages to and from someone, oldest at the bottom like a chat. */
export function MessageThread({ messages, tz, showBody = true, unread }: { messages: ThreadMessage[]; tz: string; showBody?: boolean; unread?: Set<string> }) {
  if (!messages.length) return <p className="text-sm text-slate-500">No messages yet.</p>;
  return (
    <ul className="space-y-2 text-sm">
      {messages.map((m) => {
        const inbound = m.direction === "inbound";
        const when = inbound ? m.created_at : m.status === "sent" ? m.sent_at : m.send_at;
        const state = inbound ? "Received" : m.status === "sent" ? "Sent" : m.status === "queued" ? "Scheduled" : m.status === "failed" ? "Failed" : m.status;
        return (
          <li key={m.id} className={`max-w-[85%] rounded-lg px-3 py-2 ${inbound ? (unread?.has(m.id) ? "bg-amber-50 ring-1 ring-amber-200" : "bg-slate-100") : "ml-auto bg-sky-50 ring-1 ring-sky-100"}`}>
            <p className="text-xs text-slate-500">
              {m.channel === "sms" ? "Text" : "Email"} {inbound ? `from ${m.from_address ?? "?"}` : `to ${m.to_address}`}
              {m.automation_id ? " · automatic" : ""} · <span className={m.status === "failed" ? "text-rose-700" : ""} title={m.error ?? undefined}>{state} {formatDateTime(when, tz)}</span>
            </p>
            {m.subject && <p className="font-medium">{m.subject}</p>}
            {showBody && <p className="whitespace-pre-line text-slate-800">{m.body}</p>}
          </li>
        );
      })}
    </ul>
  );
}
