import { requireOffice } from "@/lib/session";
import { Button, Card, Field, Input, PageHeader, Select } from "@/components/ui";
import { formatCents } from "@/lib/format";
import { archiveService, deleteRule, savePromo, saveRule, saveService, togglePromo } from "./actions";
import { promoLabel } from "@his/shared";
import { RuleForm } from "./rule-form";

export const metadata = { title: "Services & pricing" };

const FIELD_LABEL: Record<string, string> = { square_feet: "Square feet", year_built: "Year built", age_years: "Home age (years)", foundation: "Foundation", distance_miles: "Distance (miles)" };
const OP_LABEL: Record<string, string> = { gt: ">", gte: "≥", lt: "<", lte: "≤", eq: "=", between: "between" };

export default async function ServicesPage() {
  const { supabase } = await requireOffice();
  const [{ data: services }, { data: rules }, { data: templates }, { data: promos }] = await Promise.all([
    supabase.from("services").select("*").eq("is_active", true).order("kind").order("sort_order"),
    supabase.from("pricing_rules").select("*, services(name)").order("sort_order"),
    supabase.from("templates").select("id, name").eq("is_active", true),
    supabase.from("promo_codes").select("*").order("created_at", { ascending: false }),
  ]);

  return (
    <>
      <PageHeader title="Services & pricing" subtitle="What clients can book, and how the price changes with the house." />
      <div className="space-y-6">
        <Card title="Services and add-ons">
          <div className="space-y-3">
            {(services ?? []).map((s) => (
              <form key={s.id} action={saveService} className="grid items-end gap-3 rounded-md border border-slate-200 p-3 sm:grid-cols-12">
                <input type="hidden" name="id" value={s.id} />
                <Field label="Name" className="sm:col-span-3"><Input name="name" defaultValue={s.name} /></Field>
                <Field label="Type" className="sm:col-span-2">
                  <Select name="kind" defaultValue={s.kind}><option value="service">Service</option><option value="add_on">Add-on</option></Select>
                </Field>
                <Field label="Price ($)" className="sm:col-span-1"><Input name="price" defaultValue={(s.base_price_cents / 100).toFixed(2)} /></Field>
                <Field label="Minutes" className="sm:col-span-1"><Input name="duration_minutes" defaultValue={s.duration_minutes} /></Field>
                <Field label="Report template" className="sm:col-span-2">
                  <Select name="template_id" defaultValue={s.template_id ?? ""}>
                    <option value="">None</option>
                    {(templates ?? []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </Select>
                </Field>
                <label className="flex items-center gap-2 pb-2 text-sm sm:col-span-1"><input type="checkbox" name="show_online" defaultChecked={s.show_online} /> Online</label>
                <div className="flex gap-2 sm:col-span-2">
                  <Button variant="secondary">Save</Button>
                  <Button variant="ghost" formAction={archiveService}>Remove</Button>
                </div>
              </form>
            ))}
            <form action={saveService} className="grid items-end gap-3 rounded-md border border-dashed border-slate-300 p-3 sm:grid-cols-12">
              <Field label="New service" className="sm:col-span-3"><Input name="name" placeholder="e.g. Mold air sampling" /></Field>
              <Field label="Type" className="sm:col-span-2"><Select name="kind" defaultValue="add_on"><option value="service">Service</option><option value="add_on">Add-on</option></Select></Field>
              <Field label="Price ($)" className="sm:col-span-1"><Input name="price" /></Field>
              <Field label="Minutes" className="sm:col-span-1"><Input name="duration_minutes" defaultValue={30} /></Field>
              <input type="hidden" name="show_online" value="on" />
              <div className="sm:col-span-2"><Button>Add</Button></div>
            </form>
          </div>
        </Card>

        <Card title="Pricing rules">
          <ul className="mb-4 divide-y divide-slate-100 text-sm">
            {(rules ?? []).map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <strong>{r.name}</strong>
                  <span className="ml-2 text-slate-500">
                    {r.services?.name ?? "All services"}: if {FIELD_LABEL[r.field]} {OP_LABEL[r.operator]} {r.field === "foundation" ? r.value_text : r.value_num}{r.operator === "between" ? ` and ${r.value_num2}` : ""},
                    {" "}add {formatCents(r.adjust_cents)}{r.adjust_type === "per_unit" ? ` per ${r.unit_size} over ${r.value_num}` : ""}
                    {r.adjust_minutes ? ` and ${r.adjust_minutes} min` : ""}
                  </span>
                </span>
                <form action={deleteRule}><input type="hidden" name="id" value={r.id} /><Button variant="ghost">Delete</Button></form>
              </li>
            ))}
          </ul>
          <RuleForm action={saveRule} services={(services ?? []).map((s) => ({ id: s.id, name: s.name }))} />
        </Card>

        <Card title="Promo codes">
          <p className="mb-3 text-sm text-slate-600">Clients and agents enter these on the online booking page. You can also share a link that fills one in: <code className="rounded bg-slate-100 px-1">/book/your-company?code=SPRING25</code>.</p>
          {(promos ?? []).length > 0 && (
            <ul className="mb-4 divide-y divide-slate-100 text-sm">
              {(promos ?? []).map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className={p.is_active ? "" : "text-slate-400 line-through"}>
                    <strong className="font-mono">{p.code}</strong> · {promoLabel({ kind: p.kind as "percent" | "amount", value: p.value })}
                    {" · "}used {p.uses}{p.max_uses ? ` of ${p.max_uses}` : ""}{p.expires_on ? ` · until ${p.expires_on}` : ""}
                  </span>
                  <form action={togglePromo}>
                    <input type="hidden" name="id" value={p.id} /><input type="hidden" name="active" value={p.is_active ? "0" : "1"} />
                    <Button variant="ghost">{p.is_active ? "Turn off" : "Turn on"}</Button>
                  </form>
                </li>
              ))}
            </ul>
          )}
          <form action={savePromo} className="grid items-end gap-3 text-sm sm:grid-cols-6">
            <Field label="Code" className="sm:col-span-2"><Input name="code" required placeholder="SPRING25" className="uppercase" /></Field>
            <Field label="Type"><Select name="kind"><option value="percent">% off</option><option value="amount">$ off</option></Select></Field>
            <Field label="Amount"><Input name="value" type="number" min="1" step="any" required /></Field>
            <Field label="Ends (optional)"><Input name="expires_on" type="date" /></Field>
            <Field label="Max uses (optional)"><Input name="max_uses" type="number" min="1" /></Field>
            <div className="sm:col-span-6"><Button variant="secondary">Add code</Button></div>
          </form>
        </Card>
      </div>
    </>
  );
}
