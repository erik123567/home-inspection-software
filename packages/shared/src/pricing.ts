// Pricing engine shared by the web app (office + online booking) and the mobile app.
// A quote = each selected service's base price + matching pricing rules.

export type Foundation = "basement" | "crawlspace" | "slab" | "other";

export interface PropertyFacts {
  squareFeet?: number | null;
  yearBuilt?: number | null;
  foundation?: Foundation | null;
  distanceMiles?: number | null;
}

export interface ServiceInput {
  id: string;
  name: string;
  basePriceCents: number;
  durationMinutes: number;
}

export type RuleField = "square_feet" | "year_built" | "age_years" | "foundation" | "distance_miles";
export type RuleOperator = "gt" | "gte" | "lt" | "lte" | "eq" | "between";

export interface PricingRuleInput {
  id: string;
  name: string;
  serviceId: string | null; // null applies to every service
  field: RuleField;
  operator: RuleOperator;
  valueNum?: number | null;
  valueNum2?: number | null;
  valueText?: string | null;
  adjustType: "flat" | "per_unit";
  adjustCents: number;
  unitSize?: number | null;
  adjustMinutes: number;
  sortOrder?: number;
}

export interface QuoteLine {
  serviceId: string;
  name: string;
  basePriceCents: number;
  adjustments: { ruleId: string; name: string; cents: number; minutes: number }[];
  priceCents: number;
  durationMinutes: number;
}

export interface Quote {
  lines: QuoteLine[];
  subtotalCents: number;
  durationMinutes: number;
}

function factValue(field: RuleField, facts: PropertyFacts, now: Date): number | string | null {
  switch (field) {
    case "square_feet":
      return facts.squareFeet ?? null;
    case "year_built":
      return facts.yearBuilt ?? null;
    case "age_years":
      return facts.yearBuilt ? now.getFullYear() - facts.yearBuilt : null;
    case "distance_miles":
      return facts.distanceMiles ?? null;
    case "foundation":
      return facts.foundation ?? null;
  }
}

export function ruleMatches(rule: PricingRuleInput, facts: PropertyFacts, now = new Date()): boolean {
  const v = factValue(rule.field, facts, now);
  if (v === null || v === undefined) return false;
  if (typeof v === "string") {
    return rule.operator === "eq" && rule.valueText != null && v === rule.valueText;
  }
  const a = rule.valueNum ?? null;
  const b = rule.valueNum2 ?? null;
  if (a === null) return false;
  switch (rule.operator) {
    case "gt":
      return v > a;
    case "gte":
      return v >= a;
    case "lt":
      return v < a;
    case "lte":
      return v <= a;
    case "eq":
      return v === a;
    case "between":
      return b !== null && v >= a && v <= b;
  }
}

/** Cents a matching rule adds. per_unit charges adjustCents for each started unitSize above valueNum. */
export function ruleAdjustment(rule: PricingRuleInput, facts: PropertyFacts, now = new Date()): number {
  if (rule.adjustType === "flat") return rule.adjustCents;
  const v = factValue(rule.field, facts, now);
  if (typeof v !== "number" || rule.valueNum == null || !rule.unitSize || rule.unitSize <= 0) return 0;
  const over = v - rule.valueNum;
  if (over <= 0) return 0;
  return Math.ceil(over / rule.unitSize) * rule.adjustCents;
}

export function quote(
  services: ServiceInput[],
  rules: PricingRuleInput[],
  facts: PropertyFacts,
  now = new Date(),
): Quote {
  const sorted = [...rules].sort((x, y) => (x.sortOrder ?? 0) - (y.sortOrder ?? 0));
  const lines = services.map<QuoteLine>((s) => {
    const adjustments = sorted
      .filter((r) => (r.serviceId === null || r.serviceId === s.id) && ruleMatches(r, facts, now))
      .map((r) => ({ ruleId: r.id, name: r.name, cents: ruleAdjustment(r, facts, now), minutes: r.adjustMinutes }));
    const priceCents = Math.max(0, s.basePriceCents + adjustments.reduce((t, a) => t + a.cents, 0));
    const durationMinutes = Math.max(0, s.durationMinutes + adjustments.reduce((t, a) => t + a.minutes, 0));
    return { serviceId: s.id, name: s.name, basePriceCents: s.basePriceCents, adjustments, priceCents, durationMinutes };
  });
  return {
    lines,
    subtotalCents: lines.reduce((t, l) => t + l.priceCents, 0),
    durationMinutes: lines.reduce((t, l) => t + l.durationMinutes, 0),
  };
}

export function formatCents(cents: number, currency = "USD"): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
}
