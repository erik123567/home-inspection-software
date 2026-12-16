"use client";
import { useActionState, useMemo, useRef, useState } from "react";
import { sendMessage, type SendResult } from "@/app/(app)/inbox/actions";
import { Button, Input, Select, Textarea } from "@/components/ui";

export type Recipient = { key: string; label: string; contactId?: string | null; email?: string | null; phone?: string | null; smsOptIn?: boolean };
export type Template = { id: string; name: string; channel: "email" | "sms"; subject: string | null; body: string };

const FIELDS = ["client_first_name", "property_address", "inspection_date", "inspector_name", "client_portal_link", "company_phone"];

/** Write and send a one-off email or text. Merge fields like {{client_first_name}} are filled from the job. */
export function MessageComposer({ recipients, templates, inspectionId, defaultChannel = "email", defaultKey, compact }: {
  recipients: Recipient[]; templates: Template[]; inspectionId?: string | null;
  defaultChannel?: "email" | "sms"; defaultKey?: string; compact?: boolean;
}) {
  const [channel, setChannel] = useState<"email" | "sms">(defaultChannel);
  const [key, setKey] = useState(defaultKey ?? recipients[0]?.key ?? "");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const r = recipients.find((x) => x.key === key);
  const to = channel === "email" ? r?.email ?? "" : r?.phone ?? "";
  const [state, action, pending] = useActionState<SendResult | undefined, FormData>(async (prev, fd) => {
    const res = await sendMessage(prev, fd);
    if (res.ok) { setBody(""); setSubject(""); }
    return res;
  }, undefined);
  const usable = useMemo(() => templates.filter((t) => t.channel === channel), [templates, channel]);

  return (
    <form ref={form} action={action} className="space-y-3 text-sm">
      <input type="hidden" name="channel" value={channel} />
      <input type="hidden" name="to" value={to} />
      <input type="hidden" name="contact_id" value={r?.contactId ?? ""} />
      <input type="hidden" name="inspection_id" value={inspectionId ?? ""} />
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-md border border-slate-300 p-0.5" role="group" aria-label="Send as">
          {(["email", "sms"] as const).map((c) => (
            <button key={c} type="button" aria-pressed={channel === c} onClick={() => setChannel(c)}
              className={`rounded px-3 py-1 ${channel === c ? "bg-slate-900 text-white" : ""}`}>{c === "email" ? "Email" : "Text"}</button>
          ))}
        </div>
        {recipients.length > 1 && (
          <Select aria-label="To" value={key} onChange={(e) => setKey(e.target.value)} className="w-auto py-1.5">
            {recipients.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
          </Select>
        )}
        <span className="text-slate-500">{to ? `to ${to}` : channel === "email" ? "No email on file" : "No phone on file"}</span>
        {channel === "sms" && r && r.smsOptIn === false && <span className="text-amber-700">Opted out of texts</span>}
        {usable.length > 0 && (
          <Select aria-label="Use a template" value="" className="ml-auto w-auto py-1.5" onChange={(e) => {
            const t = usable.find((x) => x.id === e.target.value);
            if (t) { setBody(t.body); setSubject(t.subject ?? ""); }
          }}>
            <option value="">Use a template…</option>
            {usable.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
        )}
      </div>
      {channel === "email" && <Input name="subject" aria-label="Subject" placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} />}
      <Textarea name="body" aria-label="Message" rows={compact ? 3 : 5} value={body} onChange={(e) => setBody(e.target.value)}
        placeholder={channel === "sms" ? "Hi {{client_first_name}}, …" : "Write your message…"} />
      <div className="flex flex-wrap items-center gap-3">
        <Button disabled={pending || !to || !body.trim()}>{pending ? "Sending…" : channel === "sms" ? "Send text" : "Send email"}</Button>
        {channel === "sms" && <span className="text-xs text-slate-500">{body.length} characters</span>}
        {state?.error && <span className="text-rose-700">{state.error}</span>}
        {state?.ok && <span className="text-emerald-700">{state.note ?? "Sent"}</span>}
      </div>
      {inspectionId && !compact && <p className="text-xs text-slate-500">You can use {FIELDS.map((f) => `{{${f}}}`).join(", ")}.</p>}
    </form>
  );
}
