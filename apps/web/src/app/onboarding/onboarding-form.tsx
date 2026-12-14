"use client";
import { useActionState, useState } from "react";
import { createCompany } from "./actions";
import { Button, ErrorNote, Field, Input } from "@/components/ui";

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 63);

export function OnboardingForm() {
  const [state, action, pending] = useActionState(createCompany, {});
  const [slug, setSlug] = useState("");
  const [touched, setTouched] = useState(false);
  return (
    <form action={action} className="space-y-4">
      <Field label="Company name">
        <Input name="name" required onChange={(e) => !touched && setSlug(slugify(e.target.value))} />
      </Field>
      <Field label="Your name"><Input name="display_name" required /></Field>
      <Field label="Online booking link" hint={`Clients book at /book/${slug || "your-company"}`}>
        <Input name="slug" value={slug} required onChange={(e) => { setTouched(true); setSlug(slugify(e.target.value)); }} />
      </Field>
      <ErrorNote message={state.error} />
      <Button className="w-full" disabled={pending}>Create company</Button>
    </form>
  );
}
