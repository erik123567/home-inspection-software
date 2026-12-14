-- Logical replication publication for the PowerSync service (offline mobile app).
-- Only tables the phone needs are published.
create publication powersync for table
  public.companies, public.company_members, public.properties, public.contacts, public.services,
  public.inspections, public.inspection_services, public.inspection_contacts, public.inspection_inspectors,
  public.templates, public.template_sections, public.template_items, public.comments_library,
  public.reports, public.report_sections, public.report_items, public.item_comments,
  public.media, public.voice_notes, public.ai_suggestions;
