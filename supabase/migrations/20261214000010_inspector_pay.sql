-- How each inspector is paid, for the pay report: a share of the inspection fee, a flat
-- amount per inspection, or not tracked.
alter table public.company_members
  add column pay_type text not null default 'none' check (pay_type in ('none', 'percent', 'flat')),
  add column pay_value numeric(10, 2) not null default 0 check (pay_value >= 0);
