-- Report attachments (radon results, sewer scope videos, WDI forms...) and booking promo codes.

create table public.report_attachments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  inspection_id uuid not null references public.inspections(id) on delete cascade,
  name text not null check (length(name) between 1 and 200),
  storage_path text not null,
  content_type text,
  size_bytes bigint,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.report_attachments (inspection_id);
alter table public.report_attachments enable row level security;
create policy report_attachments_select on public.report_attachments for select using (public.can_see_inspection(inspection_id));
create policy report_attachments_write on public.report_attachments for all
  using (public.can_see_inspection(inspection_id))
  with check (public.can_see_inspection(inspection_id) and company_id = public.inspection_company(inspection_id)
              and storage_path like company_id::text || '/' || inspection_id::text || '/%');

create table public.promo_codes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  code text not null check (code ~ '^[A-Z0-9_-]{2,30}$'),
  kind text not null check (kind in ('percent', 'amount')),
  value int not null check (value > 0),
  is_active boolean not null default true,
  expires_on date,
  max_uses int check (max_uses is null or max_uses > 0),
  uses int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, code),
  check (kind <> 'percent' or value <= 100)
);
create trigger set_updated_at before update on public.promo_codes for each row execute function public.set_updated_at();
alter table public.promo_codes enable row level security;
create policy promo_codes_select on public.promo_codes for select using (public.is_member(company_id));
create policy promo_codes_write on public.promo_codes for all
  using (public.has_role(company_id, array['owner','office']::public.member_role[]))
  with check (public.has_role(company_id, array['owner','office']::public.member_role[]));

alter table public.inspections add column promo_code text;

-- Counts a use only while the code is still valid; returns false if it isn't.
create or replace function public.redeem_promo(p_company uuid, p_code text)
returns boolean language sql security definer set search_path = public as $$
  with u as (
    update public.promo_codes set uses = uses + 1
    where company_id = p_company and code = upper(p_code) and is_active
      and (expires_on is null or expires_on >= current_date)
      and (max_uses is null or uses < max_uses)
    returning 1
  ) select exists (select 1 from u);
$$;
revoke all on function public.redeem_promo(uuid, text) from public, anon, authenticated;
