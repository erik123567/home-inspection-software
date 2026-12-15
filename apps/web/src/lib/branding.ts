// Company branding: logo URL and the branded HTML version of outgoing email.

export const DEFAULT_BRAND = "#0f172a";

export function logoUrl(path: string | null | undefined) {
  if (!path) return null;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/company-assets/${path}`;
}

export function brandColor(c: string | null | undefined) {
  return c && /^#[0-9a-f]{6}$/i.test(c) ? c : DEFAULT_BRAND;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Plain-text message body → simple branded HTML (logo or name header, links made clickable, contact footer). */
export function brandedEmailHtml(text: string, company: {
  name: string; logo_path?: string | null; brand_color?: string | null; phone?: string | null; website?: string | null; email?: string | null;
}) {
  const color = brandColor(company.brand_color);
  const logo = logoUrl(company.logo_path);
  const body = esc(text)
    .replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" style="color:${color}">${u}</a>`)
    .split(/\n{2,}/).map((p) => `<p style="margin:0 0 14px">${p.replace(/\n/g, "<br>")}</p>`).join("");
  const contact = [company.phone, company.email, company.website].filter(Boolean).map((x) => esc(String(x))).join(" · ");
  return `<!doctype html><html><body style="margin:0;background:#f1f5f9;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#0f172a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:12px;overflow:hidden">
<tr><td style="border-top:4px solid ${color};padding:20px 24px 8px">${logo
    ? `<img src="${logo}" alt="${esc(company.name)}" height="44" style="height:44px;max-width:220px;display:block">`
    : `<strong style="font-size:18px">${esc(company.name)}</strong>`}</td></tr>
<tr><td style="padding:12px 24px 8px;font-size:15px;line-height:1.55">${body}</td></tr>
<tr><td style="padding:12px 24px 20px;font-size:12px;color:#64748b;border-top:1px solid #e2e8f0">${esc(company.name)}${contact ? `<br>${contact}` : ""}</td></tr>
</table></td></tr></table></body></html>`;
}
