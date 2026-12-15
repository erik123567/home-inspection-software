-- Reinspections: a new job that rechecks the defects from an earlier report.
-- Its report has one item per earlier finding, each marked repaired / partially repaired /
-- not repaired / not accessible, with new comments and photos as usual.

alter table public.inspections add column reinspection_of uuid references public.inspections(id) on delete set null;
create index on public.inspections (reinspection_of);

alter table public.report_items
  add column reinspect_comment_id uuid references public.item_comments(id) on delete set null,
  add column reinspect_status text check (reinspect_status in ('repaired', 'partially_repaired', 'not_repaired', 'not_accessible')),
  add column reference text;

-- Builds the reinspection report from the earlier report's findings (everything but informational notes).
create or replace function public.start_reinspection_report(p_inspection_id uuid)
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  rid uuid;
  cid uuid;
  orig uuid;
  orig_report uuid;
  sec record;
  new_sec uuid;
  n int := 0;
begin
  select id into rid from public.reports where inspection_id = p_inspection_id;
  if rid is not null then return rid; end if;
  select company_id, reinspection_of into cid, orig from public.inspections where id = p_inspection_id;
  if orig is null then raise exception 'not a reinspection'; end if;
  select id into orig_report from public.reports where inspection_id = orig;
  if orig_report is null then raise exception 'the original inspection has no report'; end if;

  insert into public.reports (company_id, inspection_id, title)
  values (cid, p_inspection_id, 'Reinspection Report') returning id into rid;

  for sec in
    select s.* from public.report_sections s
    where s.report_id = orig_report
      and exists (select 1 from public.item_comments c join public.report_items i on i.id = c.report_item_id
                  where i.section_id = s.id and c.severity <> 'info')
    order by s.sort_order
  loop
    insert into public.report_sections (company_id, report_id, name, sort_order)
    values (cid, rid, sec.name, sec.sort_order) returning id into new_sec;
    insert into public.report_items (company_id, report_id, section_id, name, sort_order, reinspect_comment_id, reference)
    select cid, rid, new_sec, c.title, row_number() over (order by i.sort_order, c.sort_order), c.id,
           i.name || coalesce(' · ' || c.location, '') || E'\n' || c.body
    from public.item_comments c join public.report_items i on i.id = c.report_item_id
    where i.section_id = sec.id and c.severity <> 'info';
    n := n + 1;
  end loop;

  update public.inspections set status = 'in_progress' where id = p_inspection_id and status in ('requested', 'confirmed');
  return rid;
end $$;

-- start_report() hands reinspections to the function above, so every path (web, phone sync) builds the same thing.
create or replace function public.start_report(p_inspection_id uuid, p_template_id uuid default null)
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  rid uuid;
  tid uuid := p_template_id;
  cid uuid;
  tver int;
  sec record;
  new_sec uuid;
  itm record;
  new_item uuid;
begin
  select id into rid from public.reports where inspection_id = p_inspection_id;
  if rid is not null then return rid; end if;

  if exists (select 1 from public.inspections where id = p_inspection_id and reinspection_of is not null) then
    return public.start_reinspection_report(p_inspection_id);
  end if;

  select company_id into cid from public.inspections where id = p_inspection_id;
  if cid is null then raise exception 'inspection not found'; end if;

  if tid is null then
    select s.template_id into tid
    from public.inspection_services isv join public.services s on s.id = isv.service_id
    where isv.inspection_id = p_inspection_id and s.template_id is not null
    order by s.kind, s.sort_order limit 1;
  end if;
  if tid is null then
    select id into tid from public.templates where company_id = cid and is_active order by created_at limit 1;
  end if;
  select version into tver from public.templates where id = tid;

  insert into public.reports (company_id, inspection_id, template_id, template_version)
  values (cid, p_inspection_id, tid, tver) returning id into rid;

  for sec in select * from public.template_sections where template_id = tid order by sort_order loop
    insert into public.report_sections (company_id, report_id, template_section_id, name, description, sort_order)
    values (cid, rid, sec.id, sec.name, sec.description, sec.sort_order) returning id into new_sec;
    for itm in select * from public.template_items where section_id = sec.id order by sort_order loop
      insert into public.report_items (company_id, report_id, section_id, template_item_id, name, sort_order)
      values (cid, rid, new_sec, itm.id, itm.name, itm.sort_order) returning id into new_item;
      insert into public.item_comments (company_id, report_id, report_item_id, library_comment_id, title, body, severity, cost_low_cents, cost_high_cents, sort_order)
      select cid, rid, new_item, c.id, c.title, c.body, c.severity, c.cost_low_cents, c.cost_high_cents, c.sort_order
      from public.comments_library c where c.template_item_id = itm.id and c.is_default;
    end loop;
  end loop;

  update public.inspections set status = 'in_progress' where id = p_inspection_id and status in ('requested', 'confirmed');
  return rid;
end $$;
