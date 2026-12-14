-- Repair request builder and agent portal.

-- One repair request per inspection, shared by the client and their agent (they build it together).
create table public.repair_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  inspection_id uuid not null unique references public.inspections(id) on delete cascade,
  -- [{ "comment_id": uuid, "action": "repair"|"replace"|"credit"|"evaluate", "credit_cents": int|null, "note": text|null }]
  items jsonb not null default '[]',
  notes text,
  updated_by text, -- "client" or "agent: <name>": who saved last (portal users have no login)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger set_updated_at before update on public.repair_requests for each row execute function public.set_updated_at();
alter table public.repair_requests enable row level security;
-- Company staff can read them; the client and agent edit through the token pages (server-side).
create policy repair_requests_select on public.repair_requests for select using (public.can_see_inspection(inspection_id));

-- Agent portal: a private link per agent, so agents see all their inspections with this company.
alter table public.contacts add column portal_token text unique;
update public.contacts set portal_token = encode(extensions.gen_random_bytes(18), 'hex') where type = 'agent' and portal_token is null;

create or replace function public.set_agent_portal_token() returns trigger
language plpgsql set search_path = public, extensions as $$
begin
  if new.type = 'agent' and new.portal_token is null then
    new.portal_token := encode(gen_random_bytes(18), 'hex');
  end if;
  return new;
end $$;
create trigger contacts_portal_token before insert or update of type on public.contacts
  for each row execute function public.set_agent_portal_token();

-- Whether agents can open the report from their portal once the client can.
alter table public.companies add column agent_report_access boolean not null default true;
