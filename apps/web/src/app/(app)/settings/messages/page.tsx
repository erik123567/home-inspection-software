import { requireOffice } from "@/lib/session";
import { Button, Card, Field, Input, PageHeader, Select, Textarea } from "@/components/ui";
import { emailConfigured, smsConfigured } from "@/lib/messaging";
import { addAutomation, saveAutomation } from "./actions";

export const metadata = { title: "Automated messages" };

const TRIGGER: Record<string, string> = {
  booked: "When booked", confirmed: "When confirmed", rescheduled: "When the time changes", before_inspection: "Before the inspection", after_inspection: "After the inspection",
  published: "When the report is published", unsigned: "Agreement still unsigned (before inspection)", unpaid: "Still unpaid (after inspection)",
};
const RECIPIENTS = [["client", "Client"], ["buyer_agent", "Buyer's agent"], ["listing_agent", "Listing agent"], ["inspector", "Inspector"]] as const;
const FIELDS = "{{recipient_first_name}} {{client_name}} {{client_first_name}} {{agent_name}} {{property_address}} {{inspection_date}} {{inspector_name}} {{company_name}} {{company_phone}} {{client_portal_link}} {{report_link}} {{agent_portal_link}} {{review_link}}";

export default async function MessagesSettings() {
  const { supabase } = await requireOffice();
  const { data: automations } = await supabase.from("automations").select("*, message_templates(*)").order("created_at");

  return (
    <>
      <PageHeader title="Automated messages" subtitle="Confirmations, reminders and report notices." />
      <div className="mb-6 flex flex-wrap gap-3 text-sm">
        <span className={`rounded-full px-3 py-1 ${emailConfigured() ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>Email {emailConfigured() ? "connected" : "not connected yet"}</span>
        <span className={`rounded-full px-3 py-1 ${smsConfigured() ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>Text messages {smsConfigured() ? "connected" : "not connected yet"}</span>
      </div>
      <div className="space-y-4">
        {(automations ?? []).map((a) => a.message_templates && (
          <Card key={a.id} title={a.name}>
            <form action={saveAutomation} className="grid gap-4 sm:grid-cols-4">
              <input type="hidden" name="id" value={a.id} />
              <input type="hidden" name="template_id" value={a.message_templates.id} />
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_active" defaultChecked={a.is_active} /> On</label>
              <p className="text-sm text-slate-600 sm:col-span-2">{TRIGGER[a.trigger]}</p>
              {["before_inspection", "after_inspection", "unsigned", "unpaid"].includes(a.trigger)
                ? <Field label="Hours (negative = before)"><Input name="offset_hours" defaultValue={a.offset_minutes / 60} /></Field>
                : <input type="hidden" name="offset_hours" value="0" />}
              <Field label="Send by">
                <Select name="channel" defaultValue={a.message_templates.channel}><option value="email">Email</option><option value="sms">Text message</option></Select>
              </Field>
              <fieldset className="flex flex-wrap items-center gap-3 text-sm sm:col-span-3">
                {RECIPIENTS.map(([k, label]) => (
                  <label key={k} className="flex items-center gap-1"><input type="checkbox" name="recipients" value={k} defaultChecked={a.recipients.includes(k)} />{label}</label>
                ))}
              </fieldset>
              <Field label="Subject" className="sm:col-span-4"><Input name="subject" defaultValue={a.message_templates.subject ?? ""} /></Field>
              <Field label="Message" className="sm:col-span-4" hint={`Fields: ${FIELDS}`}><Textarea name="body" rows={6} defaultValue={a.message_templates.body} /></Field>
              <div><Button variant="secondary">Save</Button></div>
            </form>
          </Card>
        ))}
        <Card title="Add a message">
          <form action={addAutomation} className="grid items-end gap-3 sm:grid-cols-5">
            <Field label="Name"><Input name="name" required placeholder="e.g. Thank-you text" /></Field>
            <Field label="When">
              <Select name="trigger">{Object.entries(TRIGGER).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
            </Field>
            <Field label="Hours (negative = before)"><Input name="offset_hours" defaultValue={0} /></Field>
            <Field label="Send by"><Select name="channel"><option value="email">Email</option><option value="sms">Text message</option></Select></Field>
            <Button>Add</Button>
          </form>
        </Card>
      </div>
    </>
  );
}
