"use client";
import { useActionState } from "react";
import { saveAgency } from "@/app/(app)/contacts/actions";
import { Button, ErrorNote, Field, Input, Textarea } from "@/components/ui";
import type { Tables } from "@his/db";

export function AgencyForm({ agency }: { agency?: Tables<"agencies"> }) {
  const [state, action, pending] = useActionState(saveAgency, {});
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      {agency && <input type="hidden" name="id" value={agency.id} />}
      <Field label="Name" className="sm:col-span-2"><Input name="name" defaultValue={agency?.name} required /></Field>
      <Field label="Phone"><Input name="phone" defaultValue={agency?.phone ?? ""} /></Field>
      <Field label="Email"><Input name="email" type="email" defaultValue={agency?.email ?? ""} /></Field>
      <Field label="Address"><Input name="address" defaultValue={agency?.address ?? ""} /></Field>
      <Field label="Website"><Input name="website" defaultValue={agency?.website ?? ""} /></Field>
      <Field label="Notes" className="sm:col-span-2"><Textarea name="notes" defaultValue={agency?.notes ?? ""} /></Field>
      <div className="space-y-2 sm:col-span-2"><ErrorNote message={state.error} /><Button disabled={pending}>{agency ? "Save" : "Add agency"}</Button></div>
    </form>
  );
}
