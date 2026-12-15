// From @powersync/common (re-exported by the React Native SDK) so tests can load it in Node too.
import { column, Schema, Table } from "@powersync/common";

// Local SQLite mirror of the Postgres tables an inspector needs in the field.
// Types: uuid/text/timestamptz/jsonb/arrays -> text, int/bool -> integer, numeric -> real.
// `id` is added automatically.

const companies = new Table({ name: column.text, timezone: column.text, phone: column.text });
const company_members = new Table({ company_id: column.text, user_id: column.text, role: column.text, display_name: column.text, color: column.text });

const properties = new Table({
  company_id: column.text, street: column.text, unit: column.text, city: column.text, state_code: column.text, postal_code: column.text,
  latitude: column.real, longitude: column.real, square_feet: column.integer, year_built: column.integer, foundation: column.text,
  bedrooms: column.real, bathrooms: column.real, occupied: column.integer, notes: column.text,
});
const contacts = new Table({ company_id: column.text, type: column.text, first_name: column.text, last_name: column.text, email: column.text, phone: column.text });
const services = new Table({ company_id: column.text, name: column.text, kind: column.text, template_id: column.text, sort_order: column.integer });

const inspections = new Table(
  {
    company_id: column.text, number: column.integer, property_id: column.text, status: column.text,
    scheduled_start: column.text, scheduled_end: column.text, access_notes: column.text, total_cents: column.integer, public_token: column.text, published_at: column.text,
    reinspection_of: column.text,
  },
  { indexes: { start: ["scheduled_start"] } },
);
const inspection_services = new Table({ company_id: column.text, inspection_id: column.text, service_id: column.text, name: column.text }, { indexes: { insp: ["inspection_id"] } });
const inspection_contacts = new Table({ company_id: column.text, inspection_id: column.text, contact_id: column.text, role: column.text }, { indexes: { insp: ["inspection_id"] } });
const inspection_inspectors = new Table({ company_id: column.text, inspection_id: column.text, member_id: column.text }, { indexes: { insp: ["inspection_id"] } });

const templates = new Table({ company_id: column.text, name: column.text, version: column.integer, is_active: column.integer, created_at: column.text });
const template_sections = new Table({ company_id: column.text, template_id: column.text, name: column.text, description: column.text, sort_order: column.integer }, { indexes: { t: ["template_id"] } });
const template_items = new Table({ company_id: column.text, section_id: column.text, name: column.text, info_fields: column.text, sort_order: column.integer }, { indexes: { s: ["section_id"] } });
const comments_library = new Table({
  company_id: column.text, template_item_id: column.text, title: column.text, body: column.text, severity: column.text,
  is_default: column.integer, cost_low_cents: column.integer, cost_high_cents: column.integer, sort_order: column.integer, tags: column.text,
}, { indexes: { item: ["template_item_id"] } });

const reports = new Table({ company_id: column.text, inspection_id: column.text, template_id: column.text, template_version: column.integer, title: column.text, version: column.integer, published_at: column.text, created_at: column.text, updated_at: column.text }, { indexes: { insp: ["inspection_id"] } });
const report_sections = new Table({ company_id: column.text, report_id: column.text, template_section_id: column.text, name: column.text, description: column.text, sort_order: column.integer }, { indexes: { r: ["report_id"] } });
const report_items = new Table({
  company_id: column.text, report_id: column.text, section_id: column.text, template_item_id: column.text, name: column.text,
  rating: column.text, info_values: column.text, notes: column.text, sort_order: column.integer, updated_at: column.text,
  reinspect_comment_id: column.text, reinspect_status: column.text, reference: column.text,
}, { indexes: { s: ["section_id"], r: ["report_id"] } });
const item_comments = new Table({
  company_id: column.text, report_id: column.text, report_item_id: column.text, library_comment_id: column.text, title: column.text, body: column.text,
  severity: column.text, location: column.text, in_summary: column.integer, cost_low_cents: column.integer, cost_high_cents: column.integer, sort_order: column.integer,
}, { indexes: { item: ["report_item_id"] } });
const media = new Table({
  company_id: column.text, inspection_id: column.text, report_item_id: column.text, item_comment_id: column.text, kind: column.text,
  storage_path: column.text, device_path: column.text, upload_state: column.text, width: column.integer, height: column.integer,
  duration_ms: column.integer, caption: column.text, taken_at: column.text, sort_order: column.integer, created_at: column.text,
  annotations: column.text /* JSON */,
}, { indexes: { item: ["report_item_id"], state: ["upload_state"] } });
const voice_notes = new Table({
  company_id: column.text, inspection_id: column.text, report_item_id: column.text, media_id: column.text, transcript: column.text, status: column.text, source: column.text, created_at: column.text,
  capture_session_id: column.text, photo_id: column.text, started_at: column.text, duration_ms: column.integer,
}, { indexes: { session: ["capture_session_id"] } });
// A hands-free walk or a rapid-fire pass through the photos; its clips are voice_notes.
const capture_sessions = new Table({
  company_id: column.text, inspection_id: column.text, mode: column.text, status: column.text, error: column.text, findings: column.integer,
  started_at: column.text, ended_at: column.text, created_at: column.text,
}, { indexes: { inspection: ["inspection_id"] } });
const ai_suggestions = new Table({
  company_id: column.text, inspection_id: column.text, voice_note_id: column.text, report_item_id: column.text, library_comment_id: column.text,
  suggested_title: column.text, suggested_body: column.text, severity: column.text, location: column.text, reason: column.text,
  confidence: column.real, decision: column.text, decided_at: column.text,
  capture_session_id: column.text, media_ids: column.text /* JSON array */, said: column.text,
}, { indexes: { item: ["report_item_id"], session: ["capture_session_id"] } });

export const AppSchema = new Schema({
  companies, company_members, properties, contacts, services, inspections, inspection_services, inspection_contacts, inspection_inspectors,
  templates, template_sections, template_items, comments_library, reports, report_sections, report_items, item_comments, media, voice_notes, ai_suggestions, capture_sessions,
});
export type LocalDB = (typeof AppSchema)["types"];

/** Tables the app writes to, and how to convert local values for Postgres on upload. */
export const UPLOADABLE: Record<string, { booleans?: string[]; json?: string[] }> = {
  inspections: {},
  reports: {},
  report_sections: {},
  report_items: { json: ["info_values"] },
  item_comments: { booleans: ["in_summary"] },
  media: { json: ["annotations"] },
  voice_notes: {},
  ai_suggestions: {},
  capture_sessions: {},
};
