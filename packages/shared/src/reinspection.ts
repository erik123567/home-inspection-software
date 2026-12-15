// Reinspection items: each earlier finding is marked with one of these.

export const REINSPECT_STATUS = {
  repaired: { label: "Repaired", tone: "good" },
  partially_repaired: { label: "Partially repaired", tone: "warn" },
  not_repaired: { label: "Not repaired", tone: "bad" },
  not_accessible: { label: "Not accessible", tone: "neutral" },
} as const;
export type ReinspectStatus = keyof typeof REINSPECT_STATUS;
export const REINSPECT_ORDER: ReinspectStatus[] = ["not_repaired", "partially_repaired", "not_accessible", "repaired"];

/** The rating the pre-publish checks should see for an item (reinspection items use their status). */
export function checkRating(item: { rating: string | null; reinspect_status?: string | null; reinspect_comment_id?: string | null; reference?: string | null }) {
  if (!item.reinspect_comment_id && !item.reference) return item.rating;
  if (!item.reinspect_status) return null;
  return item.reinspect_status === "not_repaired" || item.reinspect_status === "partially_repaired" ? "deficient" : "inspected";
}

/** Counts per status, for the reinspection summary. */
export function reinspectCounts(items: { reinspect_status?: string | null; reference?: string | null }[]) {
  const out: Record<ReinspectStatus | "unmarked", number> = { repaired: 0, partially_repaired: 0, not_repaired: 0, not_accessible: 0, unmarked: 0 };
  for (const i of items) {
    if (!i.reference) continue;
    const s = i.reinspect_status as ReinspectStatus | null | undefined;
    if (s && s in REINSPECT_STATUS) out[s]++; else out.unmarked++;
  }
  return out;
}
