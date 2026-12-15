-- Hands-free and rapid-fire capture. A capture session is one stretch of talking: either
-- continuous ("hands-free", recorded in clips while walking, photos taken in between) or a pass
-- through the photo gallery ("rapid-fire", one clip per photo). Clips are voice notes with no item
-- yet. When the session is submitted, the server transcribes the clips and turns the speech into
-- findings: each one placed in a report item, matched to the library or drafted, with its photos.
-- Findings are ai_suggestions the inspector reviews before anything goes in the report.

create table public.capture_sessions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  inspection_id uuid not null references public.inspections(id) on delete cascade,
  mode text not null check (mode in ('handsfree', 'gallery')),
  status text not null default 'recording' check (status in ('recording', 'submitted', 'processing', 'ready', 'failed')),
  attempts int not null default 0,
  error text,
  findings int,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.capture_sessions (inspection_id, created_at desc);
create index capture_sessions_queue on public.capture_sessions (status, updated_at) where status in ('submitted', 'processing');
create trigger set_updated_at before update on public.capture_sessions for each row execute function public.set_updated_at();
alter table public.capture_sessions enable row level security;
create policy capture_sessions_select on public.capture_sessions for select using (public.can_see_inspection(inspection_id));
create policy capture_sessions_write on public.capture_sessions for all
  using (public.can_see_inspection(inspection_id))
  with check (public.can_see_inspection(inspection_id) and company_id = public.inspection_company(inspection_id));

alter table public.voice_notes
  add column capture_session_id uuid references public.capture_sessions(id) on delete cascade,
  add column photo_id uuid references public.media(id) on delete set null,
  add column started_at timestamptz,
  add column duration_ms int;
create index on public.voice_notes (capture_session_id);

alter table public.ai_suggestions
  add column capture_session_id uuid references public.capture_sessions(id) on delete cascade,
  add column media_ids uuid[] not null default '{}',
  add column said text;
create index on public.ai_suggestions (capture_session_id);

-- Sync to the phone.
alter publication powersync add table public.capture_sessions;
