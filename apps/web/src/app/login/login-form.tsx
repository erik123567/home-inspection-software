"use client";
import { useActionState, useState } from "react";
import { signIn, signUp, type AuthState } from "./actions";
import { Button, ErrorNote, Field, Input } from "@/components/ui";

export function LoginForm({ next }: { next?: string }) {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [state, action, pending] = useActionState<AuthState, FormData>(mode === "in" ? signIn : signUp, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <Field label="Email"><Input name="email" type="email" autoComplete="email" required /></Field>
      <Field label="Password">
        <Input name="password" type="password" minLength={8} autoComplete={mode === "in" ? "current-password" : "new-password"} required />
      </Field>
      <ErrorNote message={state.error} />
      {state.message && <p className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{state.message}</p>}
      <Button type="submit" className="w-full" disabled={pending}>{mode === "in" ? "Sign in" : "Create account"}</Button>
      <button type="button" onClick={() => setMode(mode === "in" ? "up" : "in")} className="w-full text-center text-sm text-slate-600 hover:underline">
        {mode === "in" ? "New here? Create an account" : "Already have an account? Sign in"}
      </button>
    </form>
  );
}
