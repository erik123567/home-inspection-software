import "server-only";

/** Columns for inspection lists and cards. */
export const INSPECTION_LIST_SELECT = `
  id, number, status, scheduled_start, scheduled_end, total_cents, source,
  properties ( street, unit, city, state_code, postal_code ),
  inspection_contacts ( role, contacts ( id, first_name, last_name ) ),
  inspection_inspectors ( member_id, company_members ( display_name, color ) ),
  inspection_services ( name )
` as const;
