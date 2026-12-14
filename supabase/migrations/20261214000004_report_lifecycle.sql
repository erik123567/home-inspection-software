-- Start a report from the inspection's template, and publish it.

-- Copies the template (sections, items, default comments) into report tables. Idempotent:
-- returns the existing report if there is one. Runs as the caller, so RLS applies.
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

-- Publishes (or re-publishes) the report: bumps the version and marks the inspection published.
create or replace function public.publish_report(p_report_id uuid)
returns int language plpgsql security invoker set search_path = public as $$
declare
  r public.reports;
begin
  update public.reports set version = case when published_at is null then version else version + 1 end,
                            published_at = now()
  where id = p_report_id returning * into r;
  if r.id is null then raise exception 'report not found'; end if;
  update public.inspections set status = 'published', published_at = now() where id = r.inspection_id;
  insert into public.events (company_id, inspection_id, actor_user_id, type, data)
  values (r.company_id, r.inspection_id, auth.uid(), 'report.published', jsonb_build_object('version', r.version));
  return r.version;
end $$;
