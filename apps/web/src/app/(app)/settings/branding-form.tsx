"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui";
import { saveBranding } from "./actions";

export function BrandingForm({ logo, color }: { logo: string | null; color: string }) {
  const [state, action, pending] = useActionState(saveBranding, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-6 text-sm">
      <div className="flex items-center gap-4">
        <div className="flex h-16 w-40 items-center justify-center rounded-md border border-dashed border-slate-300 bg-slate-50 p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {logo ? <img src={logo} alt="Your logo" className="max-h-12 max-w-full object-contain" /> : <span className="text-slate-400">No logo</span>}
        </div>
        <div className="space-y-1">
          <label className="block font-medium" htmlFor="logo">Logo</label>
          <input id="logo" name="logo" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="text-sm" />
          {logo && <label className="flex items-center gap-2"><input type="checkbox" name="remove_logo" /> Remove logo</label>}
        </div>
      </div>
      <label className="space-y-1">
        <span className="block font-medium">Accent color</span>
        <input type="color" name="brand_color" defaultValue={color} className="h-10 w-16 cursor-pointer rounded border border-slate-300" />
      </label>
      <Button disabled={pending}>{pending ? "Saving…" : "Save branding"}</Button>
      {state?.error && <p className="w-full text-rose-700">{state.error}</p>}
      {state?.message && <p className="w-full text-emerald-700">{state.message}</p>}
      <p className="w-full text-slate-500">Shown on your web reports, PDFs, booking page and emails. PNG, JPG, WebP or SVG, under 2 MB. A wide logo on a transparent background looks best.</p>
    </form>
  );
}
