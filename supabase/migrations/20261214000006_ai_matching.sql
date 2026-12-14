-- AI matching: voice notes are transcribed, then matched to the company's comment library.
-- Adds a 'processing' state so the cron job and the on-demand route never work the same note twice.

alter table public.voice_notes drop constraint voice_notes_status_check;
alter table public.voice_notes add constraint voice_notes_status_check
  check (status in ('pending', 'processing', 'transcribed', 'matched', 'failed'));

alter table public.voice_notes
  add column attempts int not null default 0,
  add column error text,
  -- 'voice' for recorded audio, 'typed' for a note typed into the web editor.
  add column source text not null default 'voice' check (source in ('voice', 'typed'));

create index voice_notes_queue on public.voice_notes (status, updated_at) where status in ('pending', 'processing', 'transcribed');
create index on public.ai_suggestions (report_item_id) where decision = 'pending';

-- Per-company switch, on by default. Off means voice notes are kept as audio only.
alter table public.companies add column ai_matching boolean not null default true;

-- What the AI pulled out of the note, so accepting a suggestion fills in the comment fully.
alter table public.ai_suggestions
  add column severity public.comment_severity,
  add column location text,
  add column reason text;

-- Rows written from devices must carry the inspection's own company_id. Before this, the
-- write check only looked at the inspection, so a row could be tagged with some other company.
create or replace function public.inspection_company(iid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select company_id from public.inspections where id = iid;
$$;

do $$
declare t text;
begin
  foreach t in array array['reports','media','voice_notes','ai_suggestions','agreements']
  loop
    execute format('drop policy %I on public.%I', t || '_rw', t);
    execute format($p$create policy %I on public.%I for all
                     using (public.can_see_inspection(inspection_id))
                     with check (public.can_see_inspection(inspection_id) and company_id = public.inspection_company(inspection_id))$p$, t || '_rw', t);
  end loop;
end $$;

-- Same rule for report children: company_id must be the report's company.
create or replace function public.report_company(rid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select company_id from public.reports where id = rid;
$$;

do $$
declare t text;
begin
  foreach t in array array['report_sections','report_items','item_comments']
  loop
    execute format('drop policy %I on public.%I', t || '_rw', t);
    execute format($p$create policy %I on public.%I for all
                     using (public.can_see_report(report_id))
                     with check (public.can_see_report(report_id) and company_id = public.report_company(report_id))$p$, t || '_rw', t);
  end loop;
end $$;
