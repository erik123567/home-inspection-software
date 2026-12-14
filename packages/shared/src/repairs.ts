// Repair request builder: the buyer (and their agent) pick report items to ask the seller about.

export const REPAIR_ACTIONS = {
  repair: "Repair by a licensed contractor",
  replace: "Replace",
  credit: "Credit at closing",
  evaluate: "Further evaluation by a specialist",
} as const;
export type RepairAction = keyof typeof REPAIR_ACTIONS;

export type RepairLine = { comment_id: string; action: RepairAction; credit_cents: number | null; note: string | null };

export function isRepairAction(v: unknown): v is RepairAction {
  return typeof v === "string" && v in REPAIR_ACTIONS;
}

/** Totals for the request: credits asked for, and the cost range of everything else. */
export function repairTotals(lines: RepairLine[], costs: Record<string, { low: number | null; high: number | null }>) {
  let credit = 0, low = 0, high = 0, unpriced = 0;
  for (const l of lines) {
    if (l.action === "credit") { credit += l.credit_cents ?? 0; continue; }
    const c = costs[l.comment_id];
    if (c?.low != null && c?.high != null) { low += c.low; high += c.high; } else unpriced++;
  }
  return { credit, low, high, unpriced };
}

/** Default credit: the middle of the typical cost range, rounded to $25. */
export function suggestedCredit(low: number | null, high: number | null): number | null {
  if (low == null || high == null) return null;
  return Math.round((low + high) / 2 / 2500) * 2500;
}
