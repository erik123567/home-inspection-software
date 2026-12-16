-- Office tools: two-way messages, invoice editing and refunds, service area.

-- Messages: one-off messages from the office and texts clients send back.
alter type public.message_status add value if not exists 'received';
alter table public.messages
  add column direction text not null default 'outbound' check (direction in ('outbound', 'inbound')),
  add column from_address text,
  add column read_at timestamptz,
  add column sent_by uuid references auth.users(id) on delete set null;
create index messages_inbox_idx on public.messages (company_id, created_at desc) where direction = 'inbound';
create index messages_contact_idx on public.messages (contact_id, created_at desc);

-- Refunds are negative payments that point at the payment they refund.
alter table public.payments
  add column refund_of uuid references public.payments(id) on delete set null,
  add column stripe_refund_id text unique;

-- Invoice totals follow their lines (a discount is a negative line). Keeps the inspection's price in step.
create or replace function public.recalc_invoice() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  inv uuid := coalesce(new.invoice_id, old.invoice_id);
  sub int; disc int; insp uuid;
begin
  select coalesce(sum(amount_cents) filter (where amount_cents > 0), 0), coalesce(-sum(amount_cents) filter (where amount_cents < 0), 0)
    into sub, disc from public.invoice_lines where invoice_id = inv;
  update public.invoices set subtotal_cents = sub, discount_cents = disc, total_cents = greatest(sub - disc + tax_cents, 0)
    where id = inv returning inspection_id into insp;
  if insp is not null then
    update public.inspections set subtotal_cents = sub, discount_cents = disc where id = insp;
  end if;
  -- Re-evaluate paid/open now that the total moved.
  update public.invoices i set status = case
      when i.status in ('void', 'draft') then i.status
      when i.amount_paid_cents >= i.total_cents then 'paid'::public.invoice_status
      else 'open'::public.invoice_status end
    where i.id = inv and i.status <> 'refunded';
  return null;
end $$;
create trigger invoice_lines_recalc after insert or update or delete on public.invoice_lines
  for each row execute function public.recalc_invoice();

-- amount_paid_cents is what was collected; refunds are tracked apart so a refund never turns into a balance due.
alter table public.invoices add column refunded_cents int not null default 0;

create or replace function public.sync_invoice_paid() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  inv uuid := coalesce(new.invoice_id, old.invoice_id);
  paid int;
  back int;
begin
  select coalesce(sum(amount_cents) filter (where amount_cents > 0), 0), coalesce(-sum(amount_cents) filter (where amount_cents < 0), 0)
    into paid, back from public.payments where invoice_id = inv;
  update public.invoices i set
    amount_paid_cents = paid,
    refunded_cents = back,
    status = case
      when i.status = 'void' then i.status
      when back > 0 and back >= paid then 'refunded'::public.invoice_status
      when paid >= i.total_cents then 'paid'::public.invoice_status
      else 'open'::public.invoice_status end
  where i.id = inv;
  return null;
end $$;

-- Online booking only for these ZIP codes (empty means anywhere).
alter table public.companies add column service_zips text[] not null default '{}';
