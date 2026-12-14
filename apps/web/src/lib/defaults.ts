import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@his/db";
import { MARYLAND_TEMPLATE, DEFAULT_AGREEMENT } from "./starter-content";

/**
 * Starter content for a new company: services, pricing rules, an agreement,
 * a Maryland standards-of-practice template with a starter comment library,
 * and booking/reminder messages. Everything is editable afterwards.
 */
export async function seedCompanyDefaults(supabase: SupabaseClient<Database>, companyId: string) {
  // Template first so the home inspection service can point at it.
  const { data: template } = await supabase
    .from("templates")
    .insert({ company_id: companyId, name: MARYLAND_TEMPLATE.name, standard: MARYLAND_TEMPLATE.standard,
      description: MARYLAND_TEMPLATE.description })
    .select("id")
    .single();

  if (template) {
    for (const [si, section] of MARYLAND_TEMPLATE.sections.entries()) {
      const { data: sec } = await supabase
        .from("template_sections")
        .insert({ company_id: companyId, template_id: template.id, name: section.name, description: section.scope, sort_order: si })
        .select("id")
        .single();
      if (!sec) continue;
      for (const [ii, item] of section.items.entries()) {
        const { data: it } = await supabase
          .from("template_items")
          .insert({ company_id: companyId, section_id: sec.id, name: item.name, info_fields: item.info ?? [], sort_order: ii })
          .select("id")
          .single();
        if (!it || !item.comments?.length) continue;
        await supabase.from("comments_library").insert(
          item.comments.map((c, ci) => ({
            company_id: companyId, template_item_id: it.id, title: c.title, body: c.body, severity: c.severity,
            cost_low_cents: c.cost?.[0] ?? null, cost_high_cents: c.cost?.[1] ?? null, sort_order: ci,
          })),
        );
      }
    }
  }

  const { data: services } = await supabase
    .from("services")
    .insert([
      { company_id: companyId, kind: "service", name: "Home inspection", description: "Full home inspection to Maryland standards of practice.",
        base_price_cents: 425_00, duration_minutes: 180, template_id: template?.id ?? null, sort_order: 0 },
      { company_id: companyId, kind: "service", name: "Pre-listing inspection", base_price_cents: 375_00, duration_minutes: 180,
        template_id: template?.id ?? null, sort_order: 1 },
      { company_id: companyId, kind: "add_on", name: "Radon test", description: "48-hour continuous radon monitor.", base_price_cents: 150_00, duration_minutes: 0, sort_order: 10 },
      { company_id: companyId, kind: "add_on", name: "Wood destroying insect (WDI) inspection", base_price_cents: 95_00, duration_minutes: 30, sort_order: 11 },
      { company_id: companyId, kind: "add_on", name: "Sewer scope", base_price_cents: 225_00, duration_minutes: 45, sort_order: 12 },
      { company_id: companyId, kind: "add_on", name: "Well water test", base_price_cents: 175_00, duration_minutes: 15, sort_order: 13 },
    ], { defaultToNull: false })
    .select("id, name");

  const home = services?.find((s) => s.name === "Home inspection");
  const preList = services?.find((s) => s.name === "Pre-listing inspection");
  const rules: Database["public"]["Tables"]["pricing_rules"]["Insert"][] = [];
  for (const svc of [home, preList]) {
    if (!svc) continue;
    rules.push(
      { company_id: companyId, service_id: svc.id, name: "Size over 2,000 sq ft", field: "square_feet", operator: "gt",
        value_num: 2000, adjust_type: "per_unit", adjust_cents: 25_00, unit_size: 500, adjust_minutes: 0, sort_order: 0 },
      { company_id: companyId, service_id: svc.id, name: "Home 50+ years old", field: "age_years", operator: "gte",
        value_num: 50, adjust_type: "flat", adjust_cents: 50_00, adjust_minutes: 30, sort_order: 1 },
      { company_id: companyId, service_id: svc.id, name: "Crawlspace", field: "foundation", operator: "eq",
        value_text: "crawlspace", adjust_type: "flat", adjust_cents: 35_00, adjust_minutes: 15, sort_order: 2 },
    );
  }
  if (rules.length) await supabase.from("pricing_rules").insert(rules, { defaultToNull: false });

  await supabase.from("agreement_templates").insert({
    company_id: companyId, name: "Pre-inspection agreement (Maryland)", body: DEFAULT_AGREEMENT, is_default: true,
  });

  const { data: msgs } = await supabase
    .from("message_templates")
    .insert([
      { company_id: companyId, name: "Booking confirmation", channel: "email", subject: "Inspection booked: {{property_address}}",
        body: "Hi {{recipient_first_name}},\n\nThe inspection at {{property_address}} is booked for {{inspection_date}} with {{inspector_name}}.\n\nDetails, documents and the report: {{client_portal_link}}\n\nThank you,\n{{company_name}}" },
      { company_id: companyId, name: "Reminder (24 hours before)", channel: "email", subject: "Reminder: inspection tomorrow at {{property_address}}",
        body: "Hi {{recipient_first_name}},\n\nReminder: the inspection at {{property_address}} is {{inspection_date}}. If you haven't yet, please sign the agreement: {{client_portal_link}}\n\n{{company_name}}" },
      { company_id: companyId, name: "Inspection rescheduled", channel: "email", subject: "New time: inspection at {{property_address}}",
        body: "Hi {{recipient_first_name}},\n\nThe inspection at {{property_address}} has moved to {{inspection_date}} with {{inspector_name}}.\n\nDetails: {{client_portal_link}}\n\nQuestions? Call {{company_phone}}.\n{{company_name}}" },
      { company_id: companyId, name: "Review request", channel: "email", subject: "How did we do?",
        body: "Hi {{recipient_first_name}},\n\nThank you for choosing {{company_name}} for {{property_address}}. If we were helpful, a short review means a lot to a small business: {{review_link}}\n\nAnd if anything in the report is unclear, just reply to this email.\n\n{{inspector_name}}" },
      { company_id: companyId, name: "Report ready", channel: "email", subject: "Your inspection report for {{property_address}}",
        body: "Hi {{recipient_first_name}},\n\nThe inspection report for {{property_address}} is ready: {{report_link}}\n\n{{company_name}}" },
    ])
    .select("id, name");
  const byName = (n: string) => msgs?.find((m) => m.name === n)?.id;
  const automations: Database["public"]["Tables"]["automations"]["Insert"][] = [];
  const conf = byName("Booking confirmation");
  const rem = byName("Reminder (24 hours before)");
  const ready = byName("Report ready");
  const moved = byName("Inspection rescheduled");
  const review = byName("Review request");
  if (conf) automations.push({ company_id: companyId, name: "Send confirmation when booked", trigger: "booked", recipients: ["client", "buyer_agent"], message_template_id: conf });
  if (rem) automations.push({ company_id: companyId, name: "Remind client 24h before", trigger: "before_inspection", offset_minutes: -1440, recipients: ["client"], message_template_id: rem });
  if (ready) automations.push({ company_id: companyId, name: "Report ready", trigger: "published", recipients: ["client", "buyer_agent"], message_template_id: ready });
  if (moved) automations.push({ company_id: companyId, name: "Tell client and agent when the time changes", trigger: "rescheduled", recipients: ["client", "buyer_agent"], message_template_id: moved });
  // Sent only once a review link is set in Settings.
  if (review) automations.push({ company_id: companyId, name: "Ask for a review 2 days after", trigger: "after_inspection", offset_minutes: 2880, recipients: ["client"], message_template_id: review });
  if (automations.length) await supabase.from("automations").insert(automations, { defaultToNull: false });
}
