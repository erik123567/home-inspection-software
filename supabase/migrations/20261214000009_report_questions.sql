-- Questions clients (and buyer's agents) ask about their report, and the AI answers drawn from it.
-- Written by the server only; the office can read them to see what confused people.
create table public.report_questions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  inspection_id uuid not null references public.inspections(id) on delete cascade,
  asked_by text not null default 'client', -- client | agent: Name | preview
  question text not null,
  answer text,
  answerable boolean,
  item_ids uuid[] not null default '{}',
  created_at timestamptz not null default now()
);
create index on public.report_questions (inspection_id, created_at desc);
alter table public.report_questions enable row level security;
create policy report_questions_select on public.report_questions for select using (public.can_see_inspection(inspection_id));

-- Lets the company turn the "Ask about your report" box off.
alter table public.companies add column report_qa boolean not null default true;
