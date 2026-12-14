"use client";
import { useState } from "react";
import { mapContacts, type ImportedContact } from "@his/shared";
import { CsvImport } from "@/components/csv-import";
import { LinkButton, Select } from "@/components/ui";
import { importContacts } from "./actions";

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

export function ContactImport() {
  const [type, setType] = useState<ImportedContact["type"]>("agent");
  return (
    <CsvImport
      key={type}
      options={
        <label className="flex items-center gap-2 text-sm text-slate-700">These are
          <Select value={type} onChange={(e) => setType(e.target.value as ImportedContact["type"])} className="w-auto">
            <option value="agent">agents</option><option value="client">clients</option><option value="other">other contacts</option>
          </Select>
        </label>
      }
      map={(rows) => { const m = mapContacts(rows, type); return { rows: m.contacts, skipped: m.skipped, found: m.found }; }}
      columns={[
        ["Name", (c) => `${c.first_name} ${c.last_name}`.trim()],
        ["Type", (c) => c.type],
        ["Email", (c) => c.email ?? <span className="text-slate-400">none</span>],
        ["Phone", (c) => c.phone],
        ["Agency", (c) => c.agency],
      ]}
      run={importContacts}
      summary={(r, dry) => `${plural(r.created, "new contact")}${dry ? " will be added" : " added"}, ${r.updated} existing ${dry ? "will get" : "got"} missing details filled in, ${r.unchanged} already there${r.agencies ? `, ${`${r.agencies} new ${r.agencies === 1 ? "agency" : "agencies"}`}` : ""}.`}
      done={<LinkButton href={`/contacts?type=${type}`} variant="secondary">See {type === "other" ? "contacts" : `${type}s`}</LinkButton>}
    />
  );
}
