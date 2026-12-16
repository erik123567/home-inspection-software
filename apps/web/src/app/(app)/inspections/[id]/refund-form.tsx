"use client";
import { useActionState, useState } from "react";
import { refundPayment } from "../actions";
import { Button, Input } from "@/components/ui";

export function RefundForm({ paymentId, maxCents, online }: { paymentId: string; maxCents: number; online: boolean }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(refundPayment, undefined);
  if (state?.ok) return <span className="text-xs text-emerald-700">Refunded</span>;
  if (!open) return <button type="button" className="text-xs text-slate-600 underline" onClick={() => setOpen(true)}>Refund</button>;
  return (
    <form action={action} className="mt-2 flex w-full flex-wrap items-center gap-2 text-sm">
      <input type="hidden" name="payment_id" value={paymentId} />
      <label className="flex items-center gap-1">$<Input name="amount" aria-label="Refund amount" defaultValue={(maxCents / 100).toFixed(2)} className="w-24 py-1" /></label>
      <Input name="notes" aria-label="Refund note" placeholder="Reason (optional)" className="w-48 py-1" />
      <Button variant="danger" disabled={pending}>{pending ? "Refunding…" : online ? "Refund to card" : "Record refund"}</Button>
      <button type="button" className="text-xs underline" onClick={() => setOpen(false)}>Cancel</button>
      {state?.error && <span className="w-full text-rose-700">{state.error}</span>}
    </form>
  );
}
