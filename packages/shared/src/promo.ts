// Promo codes for online booking.

export type Promo = { kind: "percent" | "amount"; value: number; is_active: boolean; expires_on: string | null; max_uses: number | null; uses: number };

export const normalizeCode = (code: string) => code.trim().toUpperCase().replace(/\s+/g, "");

/** Discount in cents for a subtotal: percent rounds to the cent; never more than the subtotal. */
export function promoDiscount(p: Pick<Promo, "kind" | "value">, subtotalCents: number) {
  const raw = p.kind === "percent" ? Math.round((subtotalCents * Math.min(p.value, 100)) / 100) : p.value;
  return Math.max(0, Math.min(raw, subtotalCents));
}

/** Why a code can't be used today (date as YYYY-MM-DD in the company's time zone), or null if it can. */
export function promoProblem(p: Promo | null | undefined, today: string): string | null {
  if (!p || !p.is_active) return "That code isn't valid.";
  if (p.expires_on && p.expires_on < today) return "That code has expired.";
  if (p.max_uses != null && p.uses >= p.max_uses) return "That code has been used up.";
  return null;
}

export const promoLabel = (p: Pick<Promo, "kind" | "value">) =>
  p.kind === "percent" ? `${p.value}% off` : `$${(p.value / 100).toFixed(p.value % 100 ? 2 : 0)} off`;
