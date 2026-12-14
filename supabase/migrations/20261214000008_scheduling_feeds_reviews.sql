-- Rescheduling notices, calendar feeds, review requests.

-- A message is unique per automation, inspection, recipient and occurrence. The occurrence is
-- the inspection time for time-based and rescheduled messages, so moving an inspection lets the
-- reminder and the "rescheduled" notice go out again for the new time, never twice for the same one.
alter table public.messages add column occurrence text not null default '';
drop index if exists public.messages_automation_dedupe;
create unique index messages_automation_dedupe on public.messages (automation_id, inspection_id, to_address, occurrence);

alter table public.automations drop constraint if exists automations_trigger_check;
alter table public.automations add constraint automations_trigger_check
  check (trigger in ('booked', 'confirmed', 'rescheduled', 'before_inspection', 'published', 'unpaid', 'unsigned', 'after_inspection'));

-- Private iCalendar feed per team member (Google Calendar, Apple Calendar, Outlook).
alter table public.company_members add column calendar_token text unique default encode(gen_random_bytes(18), 'hex');
update public.company_members set calendar_token = encode(gen_random_bytes(18), 'hex') where calendar_token is null;
alter table public.company_members alter column calendar_token set not null;

-- Where to send happy clients for a review (Google Business Profile link, Yelp, etc.).
alter table public.companies add column review_url text;
