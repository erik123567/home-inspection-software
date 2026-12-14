-- Core schema: companies, members, people, properties, catalog, inspections, scheduling.
-- Every business table carries company_id so the same schema serves one company now
-- and many companies later. Primary keys are client-generatable UUIDs so the mobile
-- app can create rows offline (PowerSync).

create extension if not exists pgcrypto;
create extension if not exists btree_gist;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.member_role as enum ('owner', 'office', 'inspector');
create type public.contact_type as enum ('client', 'agent', 'attorney', 'lender', 'other');
create type public.inspection_status as enum ('requested', 'confirmed', 'in_progress', 'completed', 'published', 'cancelled');
create type public.inspection_contact_role as enum ('client', 'buyer_agent', 'listing_agent', 'attorney', 'other');
create type public.foundation_type as enum ('basement', 'crawlspace', 'slab', 'other');
create type public.service_kind as enum ('service', 'add_on');
create type public.booking_source as enum ('office', 'online', 'agent', 'phone', 'import');

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Companies and members
-- ---------------------------------------------------------------------------
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  email text,
  phone text,
  website text,
  address text,
  state_code char(2) default 'MD',
  license_number text,
  timezone text not null default 'America/New_York',
  logo_path text,
  -- Booking settings
  booking_enabled boolean not null default true,
  booking_lead_hours int not null default 24,
  booking_slot_minutes int not null default 30,
  default_buffer_minutes int not null default 30,
  -- Release gate: what must be true before the client can see the report
  require_signed_agreement boolean not null default true,
  require_payment boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.company_members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.member_role not null default 'inspector',
  display_name text not null,
  email text,
  phone text,
  license_number text,
  color text not null default '#2563eb',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, user_id)
);
create index on public.company_members (user_id);

-- Membership helpers. SECURITY DEFINER so policies can call them without recursion.
create or replace function public.is_member(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.company_members m
    where m.company_id = cid and m.user_id = auth.uid() and m.is_active
  );
$$;

create or replace function public.has_role(cid uuid, roles public.member_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.company_members m
    where m.company_id = cid and m.user_id = auth.uid() and m.is_active and m.role = any(roles)
  );
$$;

create or replace function public.my_member_id(cid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select m.id from public.company_members m
  where m.company_id = cid and m.user_id = auth.uid() and m.is_active
  limit 1;
$$;

-- Creates a company and makes the caller its owner (used by onboarding).
create or replace function public.create_company(p_name text, p_slug text, p_display_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  cid uuid;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  insert into public.companies (name, slug) values (p_name, p_slug) returning id into cid;
  insert into public.company_members (company_id, user_id, role, display_name, email)
  values (cid, auth.uid(), 'owner', p_display_name, (select email from auth.users where id = auth.uid()));
  -- Default working hours Mon-Fri 8:00-17:00 for the owner
  insert into public.availability_rules (company_id, member_id, weekday, start_time, end_time)
  select cid, m.id, d, '08:00', '17:00'
  from public.company_members m, generate_series(1, 5) d
  where m.company_id = cid and m.user_id = auth.uid();
  return cid;
end $$;

-- ---------------------------------------------------------------------------
-- People: agencies and contacts (clients, agents, attorneys...)
-- ---------------------------------------------------------------------------
create table public.agencies (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  phone text,
  email text,
  address text,
  website text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.agencies (company_id, name);

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  type public.contact_type not null default 'client',
  first_name text not null default '',
  last_name text not null default '',
  email text,
  phone text,
  agency_id uuid references public.agencies(id) on delete set null,
  license_number text,
  referral_source text,
  tags text[] not null default '{}',
  notes text,
  sms_opt_in boolean not null default false,
  email_opt_in boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.contacts (company_id, type, last_name);
create index on public.contacts (company_id, lower(email));
create index on public.contacts (agency_id);

-- ---------------------------------------------------------------------------
-- Properties
-- ---------------------------------------------------------------------------
create table public.properties (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  street text not null,
  unit text,
  city text not null default '',
  state_code char(2) not null default 'MD',
  postal_code text not null default '',
  county text,
  latitude double precision,
  longitude double precision,
  square_feet int check (square_feet is null or square_feet >= 0),
  year_built int check (year_built is null or year_built between 1600 and 2100),
  foundation public.foundation_type,
  bedrooms numeric(4,1),
  bathrooms numeric(4,1),
  mls_number text,
  occupied boolean,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.properties (company_id, street);

-- ---------------------------------------------------------------------------
-- Catalog: services, add-ons, pricing rules
-- ---------------------------------------------------------------------------
create table public.services (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  kind public.service_kind not null default 'service',
  name text not null,
  description text,
  base_price_cents int not null default 0 check (base_price_cents >= 0),
  duration_minutes int not null default 180 check (duration_minutes >= 0),
  template_id uuid, -- FK added in the templates migration
  is_active boolean not null default true,
  show_online boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.services (company_id, kind, sort_order);

-- A pricing rule adjusts a service's price (and optionally its duration) when the
-- property matches. Evaluated in sort_order by packages/shared pricing engine and by
-- public.quote_price() so web, mobile and database agree.
create table public.pricing_rules (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  service_id uuid references public.services(id) on delete cascade, -- null = all services
  name text not null,
  field text not null check (field in ('square_feet', 'year_built', 'age_years', 'foundation', 'distance_miles')),
  operator text not null check (operator in ('gt', 'gte', 'lt', 'lte', 'eq', 'between')),
  value_num numeric,
  value_num2 numeric,
  value_text text,
  -- Adjustment: flat cents, or per-unit (e.g. $10 per 100 sq ft over 2000)
  adjust_type text not null default 'flat' check (adjust_type in ('flat', 'per_unit')),
  adjust_cents int not null default 0,
  unit_size numeric, -- per_unit: size of a unit above value_num (e.g. 100 sq ft)
  adjust_minutes int not null default 0,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.pricing_rules (company_id, service_id);

-- ---------------------------------------------------------------------------
-- Scheduling: working hours and time off per inspector
-- ---------------------------------------------------------------------------
create table public.availability_rules (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  member_id uuid not null references public.company_members(id) on delete cascade,
  weekday int not null check (weekday between 0 and 6), -- 0 = Sunday
  start_time time not null,
  end_time time not null check (end_time > start_time),
  max_inspections int,
  created_at timestamptz not null default now()
);
create index on public.availability_rules (member_id, weekday);

create table public.time_off (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  member_id uuid not null references public.company_members(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  reason text,
  created_at timestamptz not null default now()
);
create index on public.time_off (member_id, starts_at);

-- ---------------------------------------------------------------------------
-- Inspections (the order). Everything else hangs off this.
-- ---------------------------------------------------------------------------
create table public.inspections (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  number serial,
  property_id uuid not null references public.properties(id) on delete restrict,
  status public.inspection_status not null default 'confirmed',
  scheduled_start timestamptz,
  scheduled_end timestamptz,
  access_notes text,
  internal_notes text,
  source public.booking_source not null default 'office',
  subtotal_cents int not null default 0,
  discount_cents int not null default 0,
  total_cents int generated always as (greatest(subtotal_cents - discount_cents, 0)) stored,
  -- Public, unguessable token for client/agent links (report, agreement, payment)
  public_token text not null unique default encode(gen_random_bytes(18), 'hex'),
  published_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (scheduled_end is null or scheduled_start is null or scheduled_end > scheduled_start)
);
create index on public.inspections (company_id, scheduled_start);
create index on public.inspections (company_id, status);
create index on public.inspections (property_id);

create table public.inspection_services (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  inspection_id uuid not null references public.inspections(id) on delete cascade,
  service_id uuid references public.services(id) on delete set null,
  name text not null,
  price_cents int not null default 0,
  duration_minutes int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.inspection_services (inspection_id);

create table public.inspection_contacts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  inspection_id uuid not null references public.inspections(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  role public.inspection_contact_role not null,
  created_at timestamptz not null default now(),
  unique (inspection_id, contact_id, role)
);
create index on public.inspection_contacts (contact_id);

create table public.inspection_inspectors (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  inspection_id uuid not null references public.inspections(id) on delete cascade,
  member_id uuid not null references public.company_members(id) on delete cascade,
  is_lead boolean not null default true,
  created_at timestamptz not null default now(),
  unique (inspection_id, member_id)
);
create index on public.inspection_inspectors (member_id);

-- Is the current user assigned to this inspection? (inspectors only see their own jobs)
create or replace function public.is_assigned(iid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.inspection_inspectors ii
    join public.company_members m on m.id = ii.member_id
    where ii.inspection_id = iid and m.user_id = auth.uid() and m.is_active
  );
$$;

-- Office/owner see every inspection in the company; inspectors see the ones assigned to them.
create or replace function public.can_see_inspection(iid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.inspections i
    where i.id = iid
      and (public.has_role(i.company_id, array['owner','office']::public.member_role[])
           or public.is_assigned(iid))
  );
$$;

-- ---------------------------------------------------------------------------
-- Audit / event log
-- ---------------------------------------------------------------------------
create table public.events (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  inspection_id uuid references public.inspections(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  actor_label text, -- e.g. "Client (online booking)"
  type text not null,
  data jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on public.events (company_id, created_at desc);
create index on public.events (inspection_id, created_at desc);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['companies','company_members','agencies','contacts','properties',
                           'services','pricing_rules','inspections']
  loop
    execute format('create trigger set_updated_at before update on public.%I
                    for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.companies enable row level security;
alter table public.company_members enable row level security;

create policy companies_select on public.companies for select using (public.is_member(id));
create policy companies_update on public.companies for update
  using (public.has_role(id, array['owner']::public.member_role[]));

create policy members_select on public.company_members for select using (public.is_member(company_id));
create policy members_write on public.company_members for all
  using (public.has_role(company_id, array['owner']::public.member_role[]))
  with check (public.has_role(company_id, array['owner']::public.member_role[]));

-- Tables any member can read; owner/office write; inspectors may also write people/properties
-- (they meet clients on site and fix addresses).
do $$
declare t text;
begin
  foreach t in array array['agencies','contacts','properties']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select using (public.is_member(company_id))', t || '_select', t);
    execute format('create policy %I on public.%I for all using (public.is_member(company_id)) with check (public.is_member(company_id))', t || '_write', t);
  end loop;

  foreach t in array array['services','pricing_rules','availability_rules','time_off']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select using (public.is_member(company_id))', t || '_select', t);
    execute format($p$create policy %I on public.%I for all
                     using (public.has_role(company_id, array['owner','office']::public.member_role[]))
                     with check (public.has_role(company_id, array['owner','office']::public.member_role[]))$p$, t || '_write', t);
  end loop;
end $$;

-- Inspectors may manage their own time off.
create policy time_off_own on public.time_off for all
  using (member_id = public.my_member_id(company_id))
  with check (member_id = public.my_member_id(company_id));

alter table public.inspections enable row level security;
-- Uses the row's own columns (not can_see_inspection) so INSERT ... RETURNING can see the new row.
create policy inspections_select on public.inspections for select
  using (public.has_role(company_id, array['owner','office']::public.member_role[]) or public.is_assigned(id));
create policy inspections_insert on public.inspections for insert
  with check (public.has_role(company_id, array['owner','office']::public.member_role[]));
create policy inspections_update on public.inspections for update
  using (public.has_role(company_id, array['owner','office']::public.member_role[]) or public.is_assigned(id))
  with check (public.is_member(company_id));
create policy inspections_delete on public.inspections for delete
  using (public.has_role(company_id, array['owner','office']::public.member_role[]));

do $$
declare t text;
begin
  foreach t in array array['inspection_services','inspection_contacts','inspection_inspectors']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select using (public.can_see_inspection(inspection_id))', t || '_select', t);
    execute format($p$create policy %I on public.%I for all
                     using (public.has_role(company_id, array['owner','office']::public.member_role[]))
                     with check (public.has_role(company_id, array['owner','office']::public.member_role[]))$p$, t || '_write', t);
  end loop;
end $$;

alter table public.events enable row level security;
create policy events_select on public.events for select
  using (public.has_role(company_id, array['owner','office']::public.member_role[])
         or (inspection_id is not null and public.can_see_inspection(inspection_id)));
create policy events_insert on public.events for insert with check (public.is_member(company_id));
