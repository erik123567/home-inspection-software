"use client";
import { useActionState, useRef, useState } from "react";
import { signAgreement } from "./actions";
import { Button, ErrorNote, Field, Input } from "@/components/ui";

export function SignForm({ token, agreementId, defaultName }: { token: string; agreementId: string; defaultName: string }) {
  const [state, action, pending] = useActionState(signAgreement, {});
  const canvas = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState("");
  const drawing = useRef(false);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [(e.clientX - r.left) * (e.currentTarget.width / r.width), (e.clientY - r.top) * (e.currentTarget.height / r.height)] as const;
  };
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    drawing.current = true;
    const ctx = e.currentTarget.getContext("2d")!;
    ctx.lineWidth = 2.5; ctx.lineCap = "round"; ctx.strokeStyle = "#0f172a";
    ctx.beginPath(); ctx.moveTo(...pos(e));
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const ctx = e.currentTarget.getContext("2d")!;
    ctx.lineTo(...pos(e)); ctx.stroke();
  };
  const up = () => { drawing.current = false; if (canvas.current) setDrawn(canvas.current.toDataURL("image/png")); };
  const clear = () => { const c = canvas.current; c?.getContext("2d")?.clearRect(0, 0, c.width, c.height); setDrawn(""); };

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="agreement_id" value={agreementId} />
      <input type="hidden" name="signature_image" value={drawn} />
      <Field label="Type your full legal name"><Input name="typed_signature" defaultValue={defaultName} required /></Field>
      <div>
        <div className="mb-1 flex items-center justify-between text-sm font-medium text-slate-700"><span>Sign here (optional)</span><button type="button" onClick={clear} className="text-xs text-slate-500 hover:underline">Clear</button></div>
        <canvas ref={canvas} width={600} height={160} onPointerDown={down} onPointerMove={move} onPointerUp={up}
          className="h-32 w-full touch-none rounded-md border border-slate-300 bg-white" />
      </div>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="agree" className="mt-1" /> I have read and agree to this inspection agreement, and I agree to sign it electronically.</label>
      <ErrorNote message={state.error} />
      <Button disabled={pending}>{pending ? "Signing…" : "Sign agreement"}</Button>
    </form>
  );
}
