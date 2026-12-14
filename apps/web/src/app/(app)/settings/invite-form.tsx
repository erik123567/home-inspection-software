"use client";
import { useActionState } from "react";
import { inviteMember } from "./actions";
import { Button, ErrorNote, Field, Input, Select } from "@/components/ui";

export function InviteForm() {
  const [state, action, pending] = useActionState(inviteMember, {});
  return (
    <form action={action} className="grid items-end gap-3 sm:grid-cols-4">
      <Field label="Name"><Input name="display_name" required /></Field>
      <Field label="Email"><Input name="email" type="email" required /></Field>
      <Field label="Role"><Select name="role" defaultValue="inspector"><option value="inspector">Inspector</option><option value="office">Office staff</option></Select></Field>
      <Button disabled={pending}>Invite</Button>
      <div className="sm:col-span-4"><ErrorNote message={state.error} />{state.message && <p className="text-sm text-emerald-700">{state.message}</p>}</div>
    </form>
  );
}
