"use client";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { createInspection, previewQuote } from "../actions";
import { Button, Card, ErrorNote, Field, Input, Select, Textarea } from "@/components/ui";
import { formatCents, type Quote } from "@his/shared";

type Opt = { id: string; label: string };
type Svc = { id: string; name: string; kind: string; base_price_cents: number };

export function NewInspectionForm(p: {
  defaultState: string; defaultDate: string; defaultTime: string;
  services: Svc[]; clients: Opt[]; agents: Opt[]; members: Opt[];
  preselectAgent?: string; preselectClient?: string;
}) {
  const [state, action, pending] = useActionState(createInspection, {});
  const formRef = useRef<HTMLFormElement>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [, startQuote] = useTransition();
  const [clientId, setClientId] = useState(p.preselectClient ?? "");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const refreshQuote = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (!formRef.current) return;
      const fd = new FormData(formRef.current);
      startQuote(async () => setQuote(await previewQuote(fd)));
    }, 250);
  };
  useEffect(refreshQuote, []);

  const main = p.services.filter((s) => s.kind === "service");
  const addOns = p.services.filter((s) => s.kind === "add_on");

  return (
    <form ref={formRef} action={action} onChange={refreshQuote} className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <Card title="Property">
          <div className="grid gap-4 sm:grid-cols-6">
            <Field label="Street address" className="sm:col-span-4"><Input name="street" required autoComplete="street-address" /></Field>
            <Field label="Unit" className="sm:col-span-2"><Input name="unit" /></Field>
            <Field label="City" className="sm:col-span-3"><Input name="city" required /></Field>
            <Field label="State" className="sm:col-span-1"><Input name="state_code" defaultValue={p.defaultState} maxLength={2} /></Field>
            <Field label="ZIP" className="sm:col-span-2"><Input name="postal_code" inputMode="numeric" /></Field>
            <Field label="Square feet" className="sm:col-span-2"><Input name="square_feet" inputMode="numeric" /></Field>
            <Field label="Year built" className="sm:col-span-2"><Input name="year_built" inputMode="numeric" /></Field>
            <Field label="Foundation" className="sm:col-span-2">
              <Select name="foundation" defaultValue="">
                <option value="">Unknown</option><option value="basement">Basement</option>
                <option value="crawlspace">Crawlspace</option><option value="slab">Slab</option><option value="other">Other</option>
              </Select>
            </Field>
          </div>
        </Card>

        <Card title="Services">
          <div className="grid gap-2 sm:grid-cols-2">
            {[...main, ...addOns].map((s, i) => (
              <label key={s.id} className="flex items-center gap-3 rounded-md border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50">
                <input type="checkbox" name="service_ids" value={s.id} defaultChecked={i === 0} />
                <span className="flex-1">{s.name}{s.kind === "add_on" && <span className="ml-1 text-xs text-slate-500">add-on</span>}</span>
                <span className="tabular-nums text-slate-500">{formatCents(s.base_price_cents)}</span>
              </label>
            ))}
          </div>
        </Card>

        <Card title="Client">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Existing client" className="sm:col-span-2">
              <Select name="client_id" value={clientId} onChange={(e) => setClientId(e.target.value)}>
                <option value="">New client</option>
                {p.clients.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </Select>
            </Field>
            {!clientId && (
              <>
                <Field label="First name"><Input name="client_first_name" /></Field>
                <Field label="Last name"><Input name="client_last_name" /></Field>
                <Field label="Email"><Input name="client_email" type="email" /></Field>
                <Field label="Phone"><Input name="client_phone" type="tel" /></Field>
              </>
            )}
          </div>
        </Card>

        <Card title="Agents">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Buyer's agent">
              <Select name="buyer_agent_id" defaultValue={p.preselectAgent ?? ""}>
                <option value="">None</option>
                {p.agents.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
              </Select>
            </Field>
            <Field label="Listing agent">
              <Select name="listing_agent_id" defaultValue="">
                <option value="">None</option>
                {p.agents.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
              </Select>
            </Field>
          </div>
          <p className="mt-2 text-xs text-slate-500">Add new agents under Clients &amp; agents.</p>
        </Card>

        <Card title="Notes">
          <div className="grid gap-4">
            <Field label="Access notes" hint="Lockbox code, occupancy, pets. Shown to the inspector."><Textarea name="access_notes" /></Field>
            <Field label="Internal notes"><Textarea name="internal_notes" /></Field>
          </div>
        </Card>
      </div>

      <div className="space-y-6">
        <Card title="Schedule">
          <div className="grid gap-4">
            <Field label="Date" hint="Leave blank to save as a request."><Input type="date" name="date" defaultValue={p.defaultDate} /></Field>
            <Field label="Start time"><Input type="time" name="time" defaultValue={p.defaultTime} step={900} /></Field>
            <Field label="Inspector">
              <Select name="member_id" defaultValue={p.members[0]?.id}>
                <option value="">Unassigned</option>
                {p.members.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </Select>
            </Field>
          </div>
        </Card>
        <Card title="Price">
          {quote?.lines.length ? (
            <div className="space-y-3 text-sm">
              {quote.lines.map((l) => (
                <div key={l.serviceId}>
                  <div className="flex justify-between font-medium"><span>{l.name}</span><span className="tabular-nums">{formatCents(l.priceCents)}</span></div>
                  {l.adjustments.map((a) => (
                    <div key={a.ruleId} className="flex justify-between pl-3 text-xs text-slate-500"><span>{a.name}</span><span className="tabular-nums">+{formatCents(a.cents)}</span></div>
                  ))}
                </div>
              ))}
              <Field label="Discount ($)"><Input name="discount" inputMode="decimal" placeholder="0" /></Field>
              <div className="flex justify-between border-t border-slate-200 pt-3 font-semibold">
                <span>Subtotal · about {Math.round(quote.durationMinutes / 60 * 10) / 10} h</span>
                <span className="tabular-nums">{formatCents(quote.subtotalCents)}</span>
              </div>
            </div>
          ) : <p className="text-sm text-slate-500">Pick a service to see the price.</p>}
        </Card>
        <ErrorNote message={state.error} />
        <Button className="w-full" disabled={pending}>{pending ? "Saving…" : "Create inspection"}</Button>
      </div>
    </form>
  );
}
