-- Templates and comment library, report data, media, AI suggestions,
-- agreements and signatures, invoices and payments, messaging, and the report release gate.

create type public.rating as enum ('inspected', 'not_inspected', 'not_present', 'deficient', 'maintenance', 'safety');
create type public.comment_severity as enum ('info', 'maintenance', 'recommendation', 'deficiency', 'safety');
create type public.upload_state as enum ('pending', 'uploading', 'uploaded', 'failed');
create type public.media_kind as enum ('photo', 'video', 'audio', 'document');
create type public.invoice_status as enum ('draft', 'open', 'paid', 'void', 'refunded');
create type public.message_channel as enum ('email', 'sms');
create type public.message_status as enum ('queued', 'sent', 'delivered', 'failed', 'cancelled');

-- ---------------------------------------------------------------------------
-- Templates (versioned) and comment library
-- ---------------------------------------------------------------------------
create table public.templates (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  description text,
  version int not null default 1,
  is_active boolean not null default true,
  -- Optional reference to the standards of practice the template satisfies, e.g. 'MD COMAR 09.36.07'
  standard text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.services
  add constraint services_template_id_fkey foreign key (template_id) references public.templates(id) on delete set null;

create table public.template_sections (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  template_id uuid not null references public.templates(id) on delete cascade,
  name text not null,
  description text, -- e.g. scope / standards text shown at the top of the section
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.template_sections (template_id, sort_order);

create table public.template_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  section_id uuid not null references public.template_sections(id) on delete cascade,
  name text not null,
  -- Information fields (e.g. "Roof covering material": ["Asphalt shingle", "Metal", ...])
  info_fields jsonb not null default '[]',
  required boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.template_items (section_id, sort_order);

-- Comment library. A comment can be tied to a template item, or be global to the company.
create table public.comments_library (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  template_item_id uuid references public.template_items(id) on delete cascade,
  title text not null,
  body text not null,
  severity public.comment_severity not null default 'info',
  is_default boolean not null default false, -- auto-added when the item is started
  tags text[] not null default '{}',
  -- Repair cost range for the repair request builder (phase 2)
  cost_low_cents int,
  cost_high_cents int,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.comments_library (company_id, template_item_id);
create index on public.comments_library using gin (to_tsvector('english', title || ' ' || body));

-- ---------------------------------------------------------------------------
-- Report data, copied from a template when the inspection starts
-- ---------------------------------------------------------------------------
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  inspection_id uuid not null references public.inspections(id) on delete cascade,
  template_id uuid references public.templates(id) on delete set null,
  template_version int,
  title text not null default 'Home Inspection Report',
  summary_note text,
  weather text,
  temperature_f int,
  people_present text,
  version int not null default 1, -- bumped on each publish (version history)
  published_at timestamptz,
  pdf_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (inspection_id)
);

create table public.report_sections (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  report_id uuid not null references public.reports(id) on delete cascade,
  template_section_id uuid references public.template_sections(id) on delete set null,
  name text not null,
  description text,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.report_sections (report_id, sort_order);

create table public.report_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  report_id uuid not null references public.reports(id) on delete cascade,
  section_id uuid not null references public.report_sections(id) on delete cascade,
  template_item_id uuid references public.template_items(id) on delete set null,
  name text not null,
  rating public.rating,
  info_values jsonb not null default '{}',
  notes text,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.report_items (report_id, section_id, sort_order);

create table public.item_comments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  report_id uuid not null references public.reports(id) on delete cascade,
  report_item_id uuid not null references public.report_items(id) on delete cascade,
  library_comment_id uuid references public.comments_library(id) on delete set null,
  title text not null,
  body text not null,
  severity public.comment_severity not null default 'info',
  location text,
  in_summary boolean not null default false,
  cost_low_cents int,
  cost_high_cents int,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.item_comments (report_item_id, sort_order);

-- Media is append-only from the device: saved locally first, uploaded in the background.
create table public.media (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  inspection_id uuid not null references public.inspections(id) on delete cascade,
  report_item_id uuid references public.report_items(id) on delete set null,
  item_comment_id uuid references public.item_comments(id) on delete set null,
  kind public.media_kind not null default 'photo',
  storage_path text, -- set once uploaded
  device_path text,  -- local file on the phone
  upload_state public.upload_state not null default 'pending',
  width int,
  height int,
  duration_ms int,
  caption text,
  annotations jsonb, -- arrows, circles, text drawn on the photo
  taken_at timestamptz,
  sort_order int not null default 0,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.media (inspection_id);
create index on public.media (report_item_id, sort_order);

-- ---------------------------------------------------------------------------
-- AI: voice notes and suggestions (feedback loop for better matching)
-- ---------------------------------------------------------------------------
create table public.voice_notes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  inspection_id uuid not null references public.inspections(id) on delete cascade,
  report_item_id uuid references public.report_items(id) on delete set null,
  media_id uuid references public.media(id) on delete set null,
  transcript text,
  status text not null default 'pending' check (status in ('pending', 'transcribed', 'matched', 'failed')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.ai_suggestions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  inspection_id uuid not null references public.inspections(id) on delete cascade,
  voice_note_id uuid references public.voice_notes(id) on delete cascade,
  report_item_id uuid references public.report_items(id) on delete set null,
  library_comment_id uuid references public.comments_library(id) on delete set null,
  suggested_title text,
  suggested_body text,
  confidence numeric(4,3),
  model text,
  decision text not null default 'pending' check (decision in ('pending', 'accepted', 'edited', 'rejected')),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.ai_suggestions (inspection_id);

-- ---------------------------------------------------------------------------
-- Agreements and signatures
-- ---------------------------------------------------------------------------
create table public.agreement_templates (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  -- Body with merge fields like {{client_name}}, {{property_address}}, {{fee}}, {{inspection_date}}
  body text not null,
  is_default boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.agreements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  inspection_id uuid not null references public.inspections(id) on delete cascade,
  agreement_template_id uuid references public.agreement_templates(id) on delete set null,
  -- Rendered text frozen at send time, so what was signed never changes
  rendered_body text not null,
  body_sha256 text not null,
  sent_at timestamptz,
  signed_at timestamptz,
  signed_pdf_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.agreements (inspection_id);

create table public.signatures (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  agreement_id uuid not null references public.agreements(id) on delete cascade,
  contact_id uuid references public.contacts(id) on delete set null,
  signer_name text not null,
  signer_email text,
  signature_image text, -- data URL or storage path of the drawn signature
  typed_signature text,
  ip_address inet,
  user_agent text,
  body_sha256 text not null, -- hash of the text the signer saw
  signed_at timestamptz not null default now()
);
create index on public.signatures (agreement_id);

-- ---------------------------------------------------------------------------
-- Money: invoices, lines, payments
-- ---------------------------------------------------------------------------
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  inspection_id uuid references public.inspections(id) on delete cascade,
  number serial,
  status public.invoice_status not null default 'open',
  subtotal_cents int not null default 0,
  discount_cents int not null default 0,
  tax_cents int not null default 0,
  total_cents int not null default 0,
  amount_paid_cents int not null default 0,
  due_at timestamptz,
  stripe_checkout_session_id text,
  stripe_payment_intent_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.invoices (inspection_id);

create table public.invoice_lines (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  description text not null,
  quantity int not null default 1,
  unit_price_cents int not null default 0,
  amount_cents int generated always as (quantity * unit_price_cents) stored,
  sort_order int not null default 0
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  amount_cents int not null,
  method text not null default 'card' check (method in ('card', 'ach', 'check', 'cash', 'other')),
  stripe_payment_intent_id text unique,
  stripe_charge_id text,
  notes text,
  received_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index on public.payments (invoice_id);

-- Keep invoice.amount_paid / status in sync with payments.
create or replace function public.sync_invoice_paid() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  inv uuid := coalesce(new.invoice_id, old.invoice_id);
begin
  update public.invoices i set
    amount_paid_cents = coalesce((select sum(amount_cents) from public.payments p where p.invoice_id = inv), 0),
    status = case
      when i.status in ('void', 'refunded') then i.status
      when coalesce((select sum(amount_cents) from public.payments p where p.invoice_id = inv), 0) >= i.total_cents then 'paid'::public.invoice_status
      else 'open'::public.invoice_status end
  where i.id = inv;
  return null;
end $$;
create trigger payments_sync after insert or update or delete on public.payments
  for each row execute function public.sync_invoice_paid();

-- ---------------------------------------------------------------------------
-- Messaging and automations
-- ---------------------------------------------------------------------------
create table public.message_templates (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  channel public.message_channel not null default 'email',
  subject text,
  body text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.automations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  trigger text not null check (trigger in ('booked', 'confirmed', 'before_inspection', 'published', 'unpaid', 'unsigned', 'after_inspection')),
  offset_minutes int not null default 0, -- e.g. -1440 = 24h before
  recipients text[] not null default '{client}', -- client, buyer_agent, listing_agent, inspector
  message_template_id uuid not null references public.message_templates(id) on delete cascade,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  inspection_id uuid references public.inspections(id) on delete cascade,
  contact_id uuid references public.contacts(id) on delete set null,
  automation_id uuid references public.automations(id) on delete set null,
  channel public.message_channel not null,
  to_address text not null,
  subject text,
  body text not null,
  status public.message_status not null default 'queued',
  send_at timestamptz not null default now(),
  sent_at timestamptz,
  provider_id text,
  error text,
  created_at timestamptz not null default now()
);
create index on public.messages (status, send_at);
create index on public.messages (inspection_id);

-- ---------------------------------------------------------------------------
-- Release gate: can the client see the report?
-- ---------------------------------------------------------------------------
create or replace function public.inspection_release_status(iid uuid)
returns table (is_published boolean, agreement_signed boolean, paid boolean, releasable boolean)
language sql stable security definer set search_path = public as $$
  with i as (
    select i.*, c.require_signed_agreement, c.require_payment
    from public.inspections i join public.companies c on c.id = i.company_id
    where i.id = iid
  ),
  a as (
    select bool_or(signed_at is not null) as signed,
           count(*) > 0 as has_any
    from public.agreements where inspection_id = iid
  ),
  p as (
    select coalesce(bool_and(status = 'paid' or total_cents = 0), true) as paid
    from public.invoices where inspection_id = iid and status <> 'void'
  )
  select
    i.published_at is not null,
    coalesce(a.signed, false),
    p.paid and (i.total_cents = 0 or exists (select 1 from public.invoices v where v.inspection_id = iid and v.status = 'paid')),
    i.published_at is not null
      and (not i.require_signed_agreement or coalesce(a.signed, false))
      and (not i.require_payment or (p.paid and (i.total_cents = 0 or exists (select 1 from public.invoices v where v.inspection_id = iid and v.status = 'paid'))))
  from i, a, p;
$$;

-- ---------------------------------------------------------------------------
-- updated_at triggers and RLS
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['templates','template_sections','template_items','comments_library',
                           'reports','report_sections','report_items','item_comments','media',
                           'voice_notes','ai_suggestions','agreement_templates','agreements',
                           'invoices','message_templates','automations']
  loop
    execute format('create trigger set_updated_at before update on public.%I
                    for each row execute function public.set_updated_at()', t);
  end loop;

  -- Company-wide configuration: any member reads, owner/office write
  foreach t in array array['templates','template_sections','template_items','comments_library',
                           'agreement_templates','message_templates','automations']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select using (public.is_member(company_id))', t || '_select', t);
    execute format($p$create policy %I on public.%I for all
                     using (public.has_role(company_id, array['owner','office']::public.member_role[]))
                     with check (public.has_role(company_id, array['owner','office']::public.member_role[]))$p$, t || '_write', t);
  end loop;

  -- Inspection-scoped working data: whoever can see the inspection can read and write it
  foreach t in array array['reports','media','voice_notes','ai_suggestions','agreements']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for all using (public.can_see_inspection(inspection_id)) with check (public.can_see_inspection(inspection_id))', t || '_rw', t);
  end loop;
end $$;

-- Report children are scoped through the report
create or replace function public.can_see_report(rid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.reports r where r.id = rid and public.can_see_inspection(r.inspection_id));
$$;

do $$
declare t text;
begin
  foreach t in array array['report_sections','report_items','item_comments']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for all using (public.can_see_report(report_id)) with check (public.can_see_report(report_id))', t || '_rw', t);
  end loop;
end $$;

alter table public.signatures enable row level security;
create policy signatures_select on public.signatures for select using (public.is_member(company_id));
-- Signatures are inserted by the server (service role) from the public signing page only.

alter table public.invoices enable row level security;
alter table public.invoice_lines enable row level security;
alter table public.payments enable row level security;
alter table public.messages enable row level security;
create policy invoices_select on public.invoices for select
  using (public.has_role(company_id, array['owner','office']::public.member_role[])
         or (inspection_id is not null and public.can_see_inspection(inspection_id)));
create policy invoices_write on public.invoices for all
  using (public.has_role(company_id, array['owner','office']::public.member_role[]))
  with check (public.has_role(company_id, array['owner','office']::public.member_role[]));
create policy invoice_lines_select on public.invoice_lines for select
  using (exists (select 1 from public.invoices i where i.id = invoice_id));
create policy invoice_lines_write on public.invoice_lines for all
  using (public.has_role(company_id, array['owner','office']::public.member_role[]))
  with check (public.has_role(company_id, array['owner','office']::public.member_role[]));
create policy payments_select on public.payments for select
  using (public.has_role(company_id, array['owner','office']::public.member_role[]));
create policy payments_write on public.payments for all
  using (public.has_role(company_id, array['owner','office']::public.member_role[]))
  with check (public.has_role(company_id, array['owner','office']::public.member_role[]));
create policy messages_select on public.messages for select
  using (public.has_role(company_id, array['owner','office']::public.member_role[]));
create policy messages_write on public.messages for all
  using (public.has_role(company_id, array['owner','office']::public.member_role[]))
  with check (public.has_role(company_id, array['owner','office']::public.member_role[]));

-- ---------------------------------------------------------------------------
-- Storage bucket for photos, video, audio, signed PDFs (private)
-- Path convention: {company_id}/{inspection_id}/{media_id}.{ext}
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('inspection-media', 'inspection-media', false)
on conflict (id) do nothing;

create policy media_objects_rw on storage.objects for all
  using (bucket_id = 'inspection-media' and public.is_member(((storage.foldername(name))[1])::uuid))
  with check (bucket_id = 'inspection-media' and public.is_member(((storage.foldername(name))[1])::uuid));
