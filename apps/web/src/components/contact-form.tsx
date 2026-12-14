"use client";
import { useActionState } from "react";
import { saveContact } from "@/app/(app)/contacts/actions";
import { Button, ErrorNote, Field, Input, Select, Textarea } from "@/components/ui";
import type { Tables } from "@his/db";

export function ContactForm({ contact, agencies, defaultType }: { contact?: Tables<"contacts">; agencies: { id: string; name: string }[]; defaultType?: string }) {
  const [state, action, pending] = useActionState(saveContact, {});
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      {contact && <input type="hidden" name="id" value={contact.id} />}
      <Field label="Type">
        <Select name="type" defaultValue={contact?.type ?? defaultType ?? "client"}>
          <option value="client">Client</option><option value="agent">Agent</option><option value="attorney">Attorney</option>
          <option value="lender">Lender</option><option value="other">Other</option>
        </Select>
      </Field>
      <Field label="Agency">
        <Select name="agency_id" defaultValue={contact?.agency_id ?? ""}>
          <option value="">None</option>
          {agencies.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </Select>
      </Field>
      <Field label="First name"><Input name="first_name" defaultValue={contact?.first_name} /></Field>
      <Field label="Last name"><Input name="last_name" defaultValue={contact?.last_name} /></Field>
      <Field label="Email"><Input name="email" type="email" defaultValue={contact?.email ?? ""} /></Field>
      <Field label="Phone"><Input name="phone" type="tel" defaultValue={contact?.phone ?? ""} /></Field>
      <Field label="License number"><Input name="license_number" defaultValue={contact?.license_number ?? ""} /></Field>
      <Field label="Referral source"><Input name="referral_source" defaultValue={contact?.referral_source ?? ""} /></Field>
      <Field label="Tags" hint="Comma separated" className="sm:col-span-2"><Input name="tags" defaultValue={contact?.tags.join(", ")} /></Field>
      <Field label="Notes" className="sm:col-span-2"><Textarea name="notes" defaultValue={contact?.notes ?? ""} /></Field>
      <div className="sm:col-span-2 space-y-2">
        <ErrorNote message={state.error} />
        <Button disabled={pending}>{contact ? "Save" : "Add contact"}</Button>
      </div>
    </form>
  );
}
