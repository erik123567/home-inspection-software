"use client";
import { useState } from "react";
import { Button, Field, Input, Select } from "@/components/ui";

export function RuleForm({ action, services }: { action: (f: FormData) => Promise<void>; services: { id: string; name: string }[] }) {
  const [field, setField] = useState("square_feet");
  const [op, setOp] = useState("gt");
  const [adjType, setAdjType] = useState("flat");
  return (
    <form action={action} className="grid items-end gap-3 rounded-md border border-dashed border-slate-300 p-3 sm:grid-cols-6">
      <Field label="Rule name" className="sm:col-span-2"><Input name="name" placeholder="e.g. Large home" required /></Field>
      <Field label="Applies to" className="sm:col-span-2">
        <Select name="service_id" defaultValue=""><option value="">All services</option>{services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
      </Field>
      <Field label="When" className="sm:col-span-2">
        <Select name="field" value={field} onChange={(e) => { setField(e.target.value); if (e.target.value === "foundation") setOp("eq"); }}>
          <option value="square_feet">Square feet</option><option value="age_years">Home age (years)</option><option value="year_built">Year built</option>
          <option value="foundation">Foundation</option><option value="distance_miles">Distance (miles)</option>
        </Select>
      </Field>
      {field === "foundation" ? (
        <>
          <input type="hidden" name="operator" value="eq" />
          <Field label="Is" className="sm:col-span-2">
            <Select name="value_text"><option value="crawlspace">Crawlspace</option><option value="basement">Basement</option><option value="slab">Slab</option><option value="other">Other</option></Select>
          </Field>
        </>
      ) : (
        <>
          <Field label="Is">
            <Select name="operator" value={op} onChange={(e) => setOp(e.target.value)}>
              <option value="gt">More than</option><option value="gte">At least</option><option value="lt">Less than</option><option value="lte">At most</option><option value="between">Between</option>
            </Select>
          </Field>
          <Field label="Value"><Input name="value" required /></Field>
          {op === "between" && <Field label="And"><Input name="value2" required /></Field>}
        </>
      )}
      <Field label="Charge">
        <Select name="adjust_type" value={adjType} onChange={(e) => setAdjType(e.target.value)}>
          <option value="flat">Flat amount</option>{field !== "foundation" && <option value="per_unit">Per unit over value</option>}
        </Select>
      </Field>
      <Field label="Amount ($)"><Input name="adjust" required /></Field>
      {adjType === "per_unit" && <Field label="Unit size" hint="e.g. 500 sq ft"><Input name="unit_size" required /></Field>}
      <Field label="Extra minutes"><Input name="adjust_minutes" defaultValue={0} /></Field>
      <div><Button>Add rule</Button></div>
    </form>
  );
}
