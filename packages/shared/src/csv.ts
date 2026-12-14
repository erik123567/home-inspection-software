// CSV parsing and column mapping for imports from ISN, Spectora and spreadsheets.

/** RFC 4180 CSV: quoted fields, doubled quotes, commas and newlines inside quotes, CRLF or LF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const s = text.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"' && field === "") quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((f) => f.trim() !== "")) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((f) => f.trim() !== "")) rows.push(row);
  return rows;
}

const norm = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Picks the first header that matches any of the names (case and punctuation ignored). */
export function findColumn(headers: string[], names: string[]): number {
  const hs = headers.map(norm);
  for (const n of names.map(norm)) {
    const i = hs.indexOf(n);
    if (i >= 0) return i;
  }
  return -1;
}

// ---------------------------------------------------------------------------
// Contacts (clients, agents) from ISN, Spectora or any spreadsheet
// ---------------------------------------------------------------------------

export type ImportedContact = {
  type: "client" | "agent" | "other";
  first_name: string; last_name: string; email: string | null; phone: string | null;
  agency: string | null; license_number: string | null; notes: string | null;
};

const CONTACT_COLUMNS = {
  first: ["first name", "firstname", "first", "given name", "agent first name", "client first name"],
  last: ["last name", "lastname", "last", "surname", "family name", "agent last name", "client last name"],
  full: ["name", "full name", "contact name", "agent name", "client name", "display name"],
  email: ["email", "email address", "e-mail", "primary email", "agent email", "client email", "email 1"],
  phone: ["mobile", "cell", "cell phone", "mobile phone", "phone", "phone number", "primary phone", "work phone", "office phone", "phone 1"],
  agency: ["agency", "brokerage", "company", "office", "agency name", "company name", "brokerage name", "real estate company"],
  license: ["license", "license number", "license #", "licence number"],
  type: ["type", "contact type", "role", "category"],
  notes: ["notes", "note", "comments"],
};

export function mapContacts(rows: string[][], defaultType: ImportedContact["type"]) {
  const [headers = [], ...data] = rows;
  const col = Object.fromEntries(Object.entries(CONTACT_COLUMNS).map(([k, names]) => [k, findColumn(headers, names)])) as Record<keyof typeof CONTACT_COLUMNS, number>;
  const get = (r: string[], i: number) => (i >= 0 ? (r[i] ?? "").trim() : "");
  const contacts: ImportedContact[] = [];
  const skipped: number[] = [];
  data.forEach((r, n) => {
    let first = get(r, col.first), last = get(r, col.last);
    if (!first && !last && col.full >= 0) {
      const full = get(r, col.full);
      // "Last, First" or "First Middle Last"
      if (full.includes(",")) { const [l, f] = full.split(",", 2); first = (f ?? "").trim(); last = (l ?? "").trim(); }
      else { const parts = full.split(/\s+/); last = parts.length > 1 ? parts.pop()! : ""; first = parts.join(" "); }
    }
    const emailRaw = get(r, col.email).toLowerCase();
    const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw) ? emailRaw : null;
    if (!first && !last && !email) { skipped.push(n + 2); return; }
    const t = get(r, col.type).toLowerCase();
    const type: ImportedContact["type"] = /agent|realtor|broker/.test(t) ? "agent" : /client|buyer|seller|customer/.test(t) ? "client" : t ? (defaultType === "agent" ? "agent" : "other") : defaultType;
    contacts.push({
      type, first_name: first, last_name: last, email,
      phone: get(r, col.phone) || null, agency: get(r, col.agency) || null,
      license_number: get(r, col.license) || null, notes: get(r, col.notes) || null,
    });
  });
  const found = Object.entries(col).filter(([, i]) => i >= 0).map(([k, i]) => `${k} ← "${headers[i]}"`);
  return { contacts, skipped, found };
}

// ---------------------------------------------------------------------------
// Comment library from a spreadsheet (Spectora library export or your own)
// ---------------------------------------------------------------------------

export type Severity = "info" | "maintenance" | "recommendation" | "deficiency" | "safety";
export type ImportedComment = {
  section: string; item: string; title: string; body: string; severity: Severity;
  cost_low_cents: number | null; cost_high_cents: number | null; is_default: boolean;
};

const COMMENT_COLUMNS = {
  section: ["section", "section name"],
  item: ["item", "item name", "subsection", "component", "subcategory"],
  title: ["title", "comment title", "name", "comment name", "short name"],
  body: ["comment", "body", "text", "comment text", "narrative", "description", "content"],
  severity: ["severity", "rating", "defect category", "category", "defect type", "type", "level", "tag"],
  low: ["cost low", "low", "min cost", "cost min", "estimate low", "low estimate"],
  high: ["cost high", "high", "max cost", "cost max", "estimate high", "high estimate"],
  cost: ["cost", "cost range", "estimate", "repair cost"],
  default: ["default", "is default", "auto add", "always include"],
};

export function toSeverity(v: string): Severity {
  const s = v.toLowerCase();
  if (/safety|hazard/.test(s)) return "safety";
  if (/major|defect|deficien|repair|replace|material/.test(s)) return "deficiency";
  if (/recommend|minor|monitor|evaluat|concern/.test(s)) return "recommendation";
  if (/mainten|upkeep|service/.test(s)) return "maintenance";
  return "info";
}

const dollars = (v: string): number | null => {
  const n = Number(v.replace(/[$,\s]/g, ""));
  return v.trim() && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
};

export function mapComments(rows: string[][]) {
  const [headers = [], ...data] = rows;
  const col = Object.fromEntries(Object.entries(COMMENT_COLUMNS).map(([k, names]) => [k, findColumn(headers, names)])) as Record<keyof typeof COMMENT_COLUMNS, number>;
  const get = (r: string[], i: number) => (i >= 0 ? (r[i] ?? "").trim() : "");
  const comments: ImportedComment[] = [];
  const skipped: number[] = [];
  data.forEach((r, n) => {
    const body = get(r, col.body);
    const section = get(r, col.section) || "General";
    const item = get(r, col.item) || section;
    if (!body) { skipped.push(n + 2); return; }
    let low = dollars(get(r, col.low)), high = dollars(get(r, col.high));
    const range = get(r, col.cost).match(/\$?\s*([\d,.]+)\s*(?:-|–|to)\s*\$?\s*([\d,.]+)/);
    if (low == null && high == null && range) { low = dollars(range[1]!); high = dollars(range[2]!); }
    if (low != null && high != null && low > high) [low, high] = [high, low];
    comments.push({
      section, item,
      title: get(r, col.title) || body.split(/[.!?]/)[0]!.slice(0, 80),
      body, severity: toSeverity(get(r, col.severity)),
      cost_low_cents: low, cost_high_cents: high,
      is_default: /^(y|yes|true|1|x)$/i.test(get(r, col.default)),
    });
  });
  const found = Object.entries(col).filter(([, i]) => i >= 0).map(([k, i]) => `${k} ← "${headers[i]}"`);
  return { comments, skipped, found };
}
