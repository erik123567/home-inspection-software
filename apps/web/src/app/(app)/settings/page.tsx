import { getContext } from "@/lib/session";
import { Button, Card, Field, Input, LinkButton, PageHeader, Select } from "@/components/ui";
import { addTimeOff, deleteTimeOff, saveCompany, saveMember } from "./actions";
import { InviteForm } from "./invite-form";
import { BrandingForm } from "./branding-form";
import { brandColor, logoUrl } from "@/lib/branding";
import { formatDateTime } from "@/lib/format";

export const metadata = { title: "Settings" };
const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default async function SettingsPage() {
  const { supabase, company, member: me, isOffice } = await getContext();
  const [{ data: members }, { data: hours }, { data: off }] = await Promise.all([
    supabase.from("company_members").select("*").order("display_name"),
    supabase.from("availability_rules").select("*"),
    supabase.from("time_off").select("*").gte("ends_at", new Date().toISOString()).order("starts_at"),
  ]);
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";

  return (
    <>
      <PageHeader title="Settings" actions={isOffice ? <LinkButton variant="secondary" href="/settings/messages">Automated messages</LinkButton> : null} />
      <div className="space-y-6">
        {isOffice && (
          <Card title="Company and booking">
            <form action={saveCompany} className="grid gap-4 sm:grid-cols-3">
              <Field label="Company name"><Input name="name" defaultValue={company.name} /></Field>
              <Field label="Email"><Input name="email" defaultValue={company.email ?? ""} /></Field>
              <Field label="Phone"><Input name="phone" defaultValue={company.phone ?? ""} /></Field>
              <Field label="Website"><Input name="website" defaultValue={company.website ?? ""} /></Field>
              <Field label="Address"><Input name="address" defaultValue={company.address ?? ""} /></Field>
              <Field label="License number"><Input name="license_number" defaultValue={company.license_number ?? ""} /></Field>
              <Field label="State"><Input name="state_code" maxLength={2} defaultValue={company.state_code ?? "MD"} /></Field>
              <Field label="Time zone">
                <Select name="timezone" defaultValue={company.timezone}>
                  {["America/New_York", "America/Chicago", "America/Denver", "America/Phoenix", "America/Los_Angeles", "America/Anchorage", "Pacific/Honolulu"].map((z) => <option key={z}>{z}</option>)}
                </Select>
              </Field>
              <div />
              <Field label="Online booking link" hint="Put this on your website." className="sm:col-span-3">
                <Input readOnly value={`${site}/book/${company.slug}`} />
              </Field>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="booking_enabled" defaultChecked={company.booking_enabled} /> Accept online bookings</label>
              <Field label="Minimum notice (hours)"><Input name="booking_lead_hours" defaultValue={company.booking_lead_hours} /></Field>
              <Field label="Start times every (minutes)"><Input name="booking_slot_minutes" defaultValue={company.booking_slot_minutes} /></Field>
              <Field label="Buffer between jobs (minutes)"><Input name="default_buffer_minutes" defaultValue={company.default_buffer_minutes} /></Field>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="require_signed_agreement" defaultChecked={company.require_signed_agreement} /> Hold report until agreement is signed</label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="require_payment" defaultChecked={company.require_payment} /> Hold report until paid</label>
              <Field label="Service area for online booking" hint="ZIP codes, or a prefix like 212* for every ZIP starting with 212. Leave empty to take bookings anywhere." className="sm:col-span-3">
                <Input name="service_zips" defaultValue={(company.service_zips ?? []).join(", ")} placeholder="21204, 21286, 212*" />
              </Field>
              <Field label="Review link" hint="Your Google review link (or Yelp, Facebook). Used by the review request message." className="sm:col-span-3">
                <Input name="review_url" type="url" defaultValue={company.review_url ?? ""} placeholder="https://g.page/r/…/review" />
              </Field>
              <label className="flex items-center gap-2 text-sm sm:col-span-3"><input type="checkbox" name="ai_matching" defaultChecked={company.ai_matching} /> AI comment suggestions: match voice notes and typed notes to your comment library</label>
              <label className="flex items-center gap-2 text-sm sm:col-span-3"><input type="checkbox" name="report_qa" defaultChecked={company.report_qa} /> &ldquo;Ask about your report&rdquo;: clients and buyer&apos;s agents can ask questions, answered by AI only from the report</label>
              <div className="sm:col-span-3"><Button>Save</Button></div>
            </form>
          </Card>
        )}

        {isOffice && (
          <Card title="Branding">
            <BrandingForm logo={logoUrl(company.logo_path)} color={brandColor(company.brand_color)} />
          </Card>
        )}

        <Card title="Your calendar feed">
          <div className="space-y-3 text-sm text-slate-700">
            <p>Add your inspections to Google Calendar, Apple Calendar or Outlook. It updates on its own when jobs are booked, moved or cancelled. Keep the link private: anyone with it can see your schedule.</p>
            <Field label="Your inspections"><Input readOnly value={`${site}/api/public/calendar/${me.calendar_token}.ics`} /></Field>
            {isOffice && <Field label="Everyone's inspections"><Input readOnly value={`${site}/api/public/calendar/${me.calendar_token}.ics?all=1`} /></Field>}
            <p className="text-slate-500">Google Calendar: Other calendars → + → From URL, paste the link. iPhone: Settings → Calendar → Accounts → Add Subscribed Calendar. Google refreshes every few hours; Apple and Outlook more often.</p>
          </div>
        </Card>

        {isOffice && (
          <Card title="Booking button for your website">
            <div className="space-y-3 text-sm text-slate-700">
              <p>Paste one of these into your website (WordPress, Wix and Squarespace all have an &ldquo;HTML&rdquo; or &ldquo;Embed code&rdquo; block).</p>
              <Field label="Booking form on the page">
                <textarea readOnly rows={3} className="w-full rounded-md border border-slate-300 bg-slate-50 p-2 font-mono text-xs" value={`<iframe src="${site}/book/${company.slug}?embed=1" style="width:100%;min-height:900px;border:0" title="Book an inspection"></iframe>\n<script>addEventListener("message",function(e){if(e.origin==="${site}"&&e.data&&e.data.bookingHeight){document.querySelectorAll('iframe[src^="${site}/book/"]').forEach(function(f){f.style.height=e.data.bookingHeight+"px"})}})</script>`} />
              </Field>
              <Field label="Button that opens the booking page">
                <textarea readOnly rows={2} className="w-full rounded-md border border-slate-300 bg-slate-50 p-2 font-mono text-xs" value={`<a href="${site}/book/${company.slug}" target="_blank" rel="noopener" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#0f172a;color:#fff;font:600 16px system-ui;text-decoration:none">Book an inspection</a>`} />
              </Field>
            </div>
          </Card>
        )}

        <Card title="Team and working hours">
          <div className="space-y-4">
            {(members ?? []).filter((m) => isOffice || m.id === me.id).map((m) => {
              const mine = (hours ?? []).filter((h) => h.member_id === m.id);
              return (
                <form key={m.id} action={saveMember} className="rounded-md border border-slate-200 p-3">
                  <input type="hidden" name="member_id" value={m.id} />
                  <div className="grid items-end gap-3 sm:grid-cols-6">
                    <Field label="Name" className="sm:col-span-2"><Input name="display_name" defaultValue={m.display_name} /></Field>
                    <Field label="Role">
                      <Select name="role" defaultValue={m.role} disabled={me.role !== "owner" || m.id === me.id}>
                        <option value="owner">Owner</option><option value="office">Office</option><option value="inspector">Inspector</option>
                      </Select>
                    </Field>
                    <Field label="License #"><Input name="license_number" defaultValue={m.license_number ?? ""} /></Field>
                    <Field label="Color"><Input type="color" name="color" defaultValue={m.color} className="h-9 p-1" /></Field>
                    {me.role === "owner" && m.role !== "office" && (
                      <Field label="Pay" hint="Used by the pay report.">
                        <div className="flex gap-1">
                          <Select name="pay_type" defaultValue={m.pay_type} className="w-28">
                            <option value="none">Not tracked</option><option value="percent">% of fee</option><option value="flat">$ per job</option>
                          </Select>
                          <Input name="pay_value" inputMode="decimal" defaultValue={String(m.pay_value)} className="w-20" />
                        </div>
                      </Field>
                    )}
                    <Field label="Max jobs/day"><Input name="max_per_day" defaultValue={mine[0]?.max_inspections ?? ""} placeholder="No limit" /></Field>
                  </div>
                  {m.role !== "office" && (
                    <div className="mt-3 grid gap-2 sm:grid-cols-7">
                      {DAY.map((label, d) => {
                        const h = mine.find((x) => x.weekday === d);
                        return (
                          <div key={d} className="rounded border border-slate-100 p-2 text-xs">
                            <label className="mb-1 flex items-center gap-1 font-medium"><input type="checkbox" name={`day_${d}`} defaultChecked={!!h} />{label}</label>
                            <Input type="time" name={`start_${d}`} defaultValue={h?.start_time.slice(0, 5) ?? "08:00"} className="mb-1 px-1 py-1 text-xs" />
                            <Input type="time" name={`end_${d}`} defaultValue={h?.end_time.slice(0, 5) ?? "17:00"} className="px-1 py-1 text-xs" />
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <div className="mt-3"><Button variant="secondary">Save {m.display_name.split(" ")[0]}</Button></div>
                </form>
              );
            })}
            {me.role === "owner" && <div className="border-t border-slate-100 pt-4"><h3 className="mb-2 text-sm font-semibold">Add a team member</h3><InviteForm /></div>}
          </div>
        </Card>

        <Card title="Time off">
          <ul className="mb-4 divide-y divide-slate-100 text-sm">
            {(off ?? []).map((t) => (
              <li key={t.id} className="flex items-center justify-between py-2">
                <span>{members?.find((m) => m.id === t.member_id)?.display_name}: {formatDateTime(t.starts_at, company.timezone)} to {formatDateTime(t.ends_at, company.timezone)}{t.reason ? ` · ${t.reason}` : ""}</span>
                <form action={deleteTimeOff}><input type="hidden" name="id" value={t.id} /><Button variant="ghost">Remove</Button></form>
              </li>
            ))}
          </ul>
          <form action={addTimeOff} className="grid items-end gap-3 sm:grid-cols-5">
            <Field label="Who">
              <Select name="member_id" defaultValue={me.id}>
                {(members ?? []).filter((m) => isOffice || m.id === me.id).map((m) => <option key={m.id} value={m.id}>{m.display_name}</option>)}
              </Select>
            </Field>
            <Field label="From"><Input type="date" name="from" required /></Field>
            <Field label="To"><Input type="date" name="to" /></Field>
            <Field label="Reason"><Input name="reason" /></Field>
            <Button variant="secondary">Add time off</Button>
          </form>
        </Card>
      </div>
    </>
  );
}
