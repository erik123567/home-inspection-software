-- Stripe Connect account per company (empty = use the platform account, i.e. your own company).
alter table public.companies add column stripe_account_id text;

-- One message per automation, inspection and recipient, so the scheduler can run as often as it likes.
-- NULL automation_id (one-off messages) never conflicts, since NULLs are distinct.
create unique index messages_automation_dedupe
  on public.messages (automation_id, inspection_id, to_address);

-- Office staff can see and cancel queued messages; sending happens server-side.
create index on public.messages (company_id, created_at desc);
