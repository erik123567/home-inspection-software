"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { formatCents, localDate, promoDiscount, type Quote } from "@his/shared";
import { checkPromo, checkServiceArea, getQuote, getSlots, submitBooking, type BookingRequest } from "./actions";
import { Button, Card, ErrorNote, Field, Input, Select, Textarea } from "@/components/ui";

type Svc = { id: string; name: string; description: string | null; kind: string; base_price_cents: number };
type Person = { first_name: string; last_name: string; email: string; phone: string };
const emptyPerson: Person = { first_name: "", last_name: "", email: "", phone: "" };

function addDays(date: string, n: number) {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export function BookingWizard({ slug, services, defaultState, timeZone, initialAgent, agentToken, initialPromo }: {
  slug: string; services: Svc[]; defaultState: string; timeZone: string;
  /** Set when an agent opens booking from their portal link. */
  initialAgent?: Person | null; agentToken?: string; initialPromo?: string;
}) {
  const router = useRouter();
  const main = services.filter((s) => s.kind === "service");
  const addOns = services.filter((s) => s.kind === "add_on");
  const [step, setStep] = useState(1);
  const [serviceId, setServiceId] = useState(main[0]?.id ?? "");
  const [addOnIds, setAddOnIds] = useState<string[]>([]);
  const [property, setProperty] = useState({ street: "", unit: "", city: "", state_code: defaultState, postal_code: "", square_feet: "", year_built: "", foundation: "" });
  const [quote, setQuote] = useState<Quote | null>(null);
  const [date, setDate] = useState(() => addDays(localDate(new Date(), timeZone), 1));
  const [slotResult, setSlotResult] = useState<{ key: string; slots: { start: string }[] } | null>(null);
  const [start, setStart] = useState("");
  const [bookedBy, setBookedBy] = useState<"client" | "agent">(initialAgent ? "agent" : "client");
  const [client, setClient] = useState<Person>(emptyPerson);
  const [agent, setAgent] = useState<Person>(initialAgent ?? emptyPerson);
  const [promoInput, setPromoInput] = useState(initialPromo ?? "");
  const [promo, setPromo] = useState<{ code: string; label: string } | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [promoPending, startPromo] = useTransition();
  const [notes, setNotes] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const serviceIds = useMemo(() => [serviceId, ...addOnIds].filter(Boolean), [serviceId, addOnIds]);
  const facts = useMemo(() => ({
    square_feet: property.square_feet ? Number(property.square_feet.replace(/,/g, "")) : null,
    year_built: property.year_built ? Number(property.year_built) : null,
    foundation: (property.foundation || null) as "basement" | "crawlspace" | "slab" | "other" | null,
  }), [property.square_feet, property.year_built, property.foundation]);

  useEffect(() => {
    const t = setTimeout(() => { getQuote(slug, serviceIds, facts).then(setQuote); }, 250);
    return () => clearTimeout(t);
  }, [slug, serviceIds, facts]);

  const slotKey = quote ? `${date}|${quote.durationMinutes}` : "";
  const slots = slotResult && slotResult.key === slotKey ? slotResult.slots : null;
  useEffect(() => {
    if (step !== 2 || !quote) return;
    let live = true;
    getSlots(slug, date, quote.durationMinutes).then((s) => live && setSlotResult({ key: `${date}|${quote.durationMinutes}`, slots: s }));
    return () => { live = false; };
  }, [step, date, slug, quote]);

  const fmtTime = (iso: string) => new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
  const fmtDay = (d: string) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" }).format(new Date(d + "T00:00:00Z"));
  const set = <K extends keyof typeof property>(k: K) => (e: { target: { value: string } }) => setProperty({ ...property, [k]: e.target.value });

  const [areaError, setAreaError] = useState<string | null>(null);
  useEffect(() => {
    const zip = property.postal_code.trim();
    if (zip.length < 5) return;
    let live = true;
    checkServiceArea(slug, zip).then((e) => live && setAreaError(e));
    return () => { live = false; };
  }, [slug, property.postal_code]);
  const outside = property.postal_code.trim().length >= 5 ? areaError : null;
  const step1Valid = serviceId && property.street && property.city && property.postal_code && !outside;
  const submit = () => {
    setError(null);
    const req: BookingRequest = {
      slug, serviceIds, start, bookedBy, client, agent: bookedBy === "agent" || agent.first_name ? agent : null, notes, website: honeypot,
      promoCode: promo?.code, agentToken,
      property: { street: property.street, unit: property.unit || null, city: property.city, state_code: property.state_code, postal_code: property.postal_code, ...facts },
    };
    startTransition(async () => {
      const res = await submitBooking(req);
      if (res.error) { setError(res.error); if (res.error.includes("taken")) setStep(2); return; }
      router.push(`/r/${res.token}?booked=1`);
    });
  };

  // The discount is recomputed from the live quote, so changing services keeps it right.
  const [promoDetail, setPromoDetail] = useState<{ kind: "percent" | "amount"; value: number } | null>(null);
  const discount = promo && quote && promoDetail ? promoDiscount(promoDetail, quote.subtotalCents) : 0;
  const applyPromo = () => startPromo(async () => {
    setPromoError(null);
    const res = await checkPromo(slug, promoInput, quote?.subtotalCents ?? 0);
    if (res.error || !res.code) { setPromo(null); setPromoDetail(null); setPromoError(res.error ?? "That code isn't valid."); return; }
    setPromo({ code: res.code, label: res.label ?? "" });
    setPromoDetail({ kind: res.kind ?? "amount", value: res.value ?? 0 });
  });

  const today = localDate(new Date(), timeZone);
  const days = Array.from({ length: 14 }, (_, k) => addDays(today, k + 1));

  return (
    <div className="grid gap-6 md:grid-cols-3">
      <div className="space-y-6 md:col-span-2">
        <ol className="flex gap-2 text-xs font-medium text-slate-500">
          {["Property & services", "Date & time", "Your details"].map((l, k) => (
            <li key={l} className={`rounded-full px-3 py-1 ${step === k + 1 ? "bg-slate-900 text-white" : "bg-white ring-1 ring-slate-200"}`}>{k + 1}. {l}</li>
          ))}
        </ol>

        {step === 1 && (
          <>
            <Card title="Property">
              <div className="grid gap-4 sm:grid-cols-6">
                <Field label="Street address" className="sm:col-span-4"><Input value={property.street} onChange={set("street")} autoComplete="street-address" /></Field>
                <Field label="Unit" className="sm:col-span-2"><Input value={property.unit} onChange={set("unit")} /></Field>
                <Field label="City" className="sm:col-span-3"><Input value={property.city} onChange={set("city")} /></Field>
                <Field label="State" className="sm:col-span-1"><Input value={property.state_code} onChange={set("state_code")} maxLength={2} /></Field>
                <Field label="ZIP" className="sm:col-span-2"><Input value={property.postal_code} onChange={set("postal_code")} inputMode="numeric" /></Field>
                <Field label="Square feet" className="sm:col-span-2" hint="Finished, approximate"><Input value={property.square_feet} onChange={set("square_feet")} inputMode="numeric" /></Field>
                <Field label="Year built" className="sm:col-span-2"><Input value={property.year_built} onChange={set("year_built")} inputMode="numeric" /></Field>
                <Field label="Foundation" className="sm:col-span-2">
                  <Select value={property.foundation} onChange={set("foundation")}>
                    <option value="">Not sure</option><option value="basement">Basement</option><option value="crawlspace">Crawlspace</option><option value="slab">Slab</option>
                  </Select>
                </Field>
              </div>
            </Card>
            <Card title="Inspection">
              <div className="space-y-2">
                {main.map((s) => (
                  <label key={s.id} className="flex items-start gap-3 rounded-md border border-slate-200 p-3 text-sm has-[:checked]:border-slate-900">
                    <input type="radio" name="service" checked={serviceId === s.id} onChange={() => setServiceId(s.id)} className="mt-1" />
                    <span className="flex-1"><span className="font-medium">{s.name}</span>{s.description && <span className="block text-slate-500">{s.description}</span>}</span>
                    <span className="tabular-nums text-slate-600">from {formatCents(s.base_price_cents)}</span>
                  </label>
                ))}
              </div>
              {addOns.length > 0 && (
                <>
                  <h3 className="mb-2 mt-5 text-sm font-semibold">Add-ons</h3>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {addOns.map((s) => (
                      <label key={s.id} className="flex items-center gap-3 rounded-md border border-slate-200 p-3 text-sm has-[:checked]:border-slate-900">
                        <input type="checkbox" checked={addOnIds.includes(s.id)} onChange={(e) => setAddOnIds(e.target.checked ? [...addOnIds, s.id] : addOnIds.filter((x) => x !== s.id))} />
                        <span className="flex-1">{s.name}</span>
                        <span className="tabular-nums text-slate-600">{formatCents(s.base_price_cents)}</span>
                      </label>
                    ))}
                  </div>
                </>
              )}
            </Card>
            {outside && <p className="mb-3 text-sm text-rose-700" role="alert">{outside}</p>}
            <Button disabled={!step1Valid} onClick={() => setStep(2)}>Choose a time</Button>
          </>
        )}

        {step === 2 && (
          <Card title="Pick a date and time">
            <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
              {days.map((d) => (
                <button key={d} type="button" onClick={() => { setDate(d); setStart(""); }}
                  className={`shrink-0 rounded-md px-3 py-2 text-sm ${d === date ? "bg-slate-900 text-white" : "bg-white ring-1 ring-slate-200 hover:bg-slate-50"}`}>{fmtDay(d)}</button>
              ))}
            </div>
            {slots === null ? <p className="text-sm text-slate-500">Checking availability…</p>
              : slots.length === 0 ? <p className="text-sm text-slate-500">No openings on this day. Try another day.</p>
              : (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {slots.map((s) => (
                    <button key={s.start} type="button" onClick={() => setStart(s.start)}
                      className={`rounded-md px-3 py-2 text-sm ${start === s.start ? "bg-slate-900 text-white" : "bg-white ring-1 ring-slate-200 hover:bg-slate-50"}`}>{fmtTime(s.start)}</button>
                  ))}
                </div>
              )}
            <div className="mt-6 flex gap-2">
              <Button variant="secondary" onClick={() => setStep(1)}>Back</Button>
              <Button disabled={!start || !slots?.some((x) => x.start === start)} onClick={() => setStep(3)}>Continue</Button>
            </div>
          </Card>
        )}

        {step === 3 && (
          <Card title="Your details">
            <div className="mb-4 flex gap-2 text-sm">
              {(["client", "agent"] as const).map((b) => (
                <button key={b} type="button" onClick={() => setBookedBy(b)}
                  className={`rounded-full px-3 py-1 ${bookedBy === b ? "bg-slate-900 text-white" : "ring-1 ring-slate-200"}`}>
                  {b === "client" ? "I'm the buyer" : "I'm the agent"}
                </button>
              ))}
            </div>
            {bookedBy === "agent" && <PersonFields title="Agent" value={agent} onChange={setAgent} />}
            <PersonFields title={bookedBy === "agent" ? "Your client (the buyer)" : "You"} value={client} onChange={setClient} />
            {bookedBy === "client" && (
              <details className="mb-4 text-sm"><summary className="cursor-pointer text-slate-600">Add your real estate agent (optional)</summary><div className="mt-3"><PersonFields title="Agent" value={agent} onChange={setAgent} /></div></details>
            )}
            <Field label="Anything we should know?" hint="Lockbox, occupancy, pets, gate codes"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
            <input type="text" tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} className="hidden" aria-hidden />
            <div className="mt-4 space-y-3">
              <ErrorNote message={error} />
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => setStep(2)}>Back</Button>
                <Button onClick={submit} disabled={pending || !client.first_name || !client.email}>{pending ? "Booking…" : "Book inspection"}</Button>
              </div>
              <p className="text-xs text-slate-500">Next you&apos;ll sign the inspection agreement and can pay online.</p>
            </div>
          </Card>
        )}
      </div>

      <aside className="md:sticky md:top-6 md:self-start">
        <Card title="Summary">
          {quote?.lines.length ? (
            <div className="space-y-2 text-sm">
              {quote.lines.map((l) => (
                <div key={l.serviceId} className="flex justify-between"><span>{l.name}</span><span className="tabular-nums">{formatCents(l.priceCents)}</span></div>
              ))}
              {promo && discount > 0 && <div className="flex justify-between text-emerald-700"><span>{promo.code} ({promo.label})</span><span className="tabular-nums">−{formatCents(discount)}</span></div>}
              <div className="flex justify-between border-t border-slate-200 pt-2 font-semibold"><span>Total</span><span className="tabular-nums">{formatCents(quote.subtotalCents - discount)}</span></div>
              <div className="flex gap-2 pt-2">
                <Input aria-label="Promo code" placeholder="Promo code" value={promoInput} onChange={(e) => setPromoInput(e.target.value)} className="py-1.5 text-sm uppercase" />
                <Button type="button" variant="secondary" disabled={!promoInput.trim() || promoPending} onClick={applyPromo}>{promoPending ? "…" : "Apply"}</Button>
              </div>
              {promoError && <p className="text-rose-700">{promoError}</p>}
              {start && <p className="pt-2 text-slate-600">{fmtDay(date)} at {fmtTime(start)}</p>}
            </div>
          ) : <p className="text-sm text-slate-500">Choose a service to see your price.</p>}
        </Card>
      </aside>
    </div>
  );
}

function PersonFields({ title, value, onChange }: { title: string; value: Person; onChange: (p: Person) => void }) {
  const set = (k: keyof Person) => (e: { target: { value: string } }) => onChange({ ...value, [k]: e.target.value });
  return (
    <fieldset className="mb-4">
      <legend className="mb-2 text-sm font-semibold">{title}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="First name"><Input value={value.first_name} onChange={set("first_name")} autoComplete="given-name" /></Field>
        <Field label="Last name"><Input value={value.last_name} onChange={set("last_name")} autoComplete="family-name" /></Field>
        <Field label="Email"><Input type="email" value={value.email} onChange={set("email")} autoComplete="email" /></Field>
        <Field label="Phone"><Input type="tel" value={value.phone} onChange={set("phone")} autoComplete="tel" /></Field>
      </div>
    </fieldset>
  );
}
