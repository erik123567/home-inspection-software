-- Company branding: a logo (public bucket, written only by the server) and an accent color.
alter table public.companies
  add column brand_color text check (brand_color is null or brand_color ~* '^#[0-9a-f]{6}$');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('company-assets', 'company-assets', true, 2097152, array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'])
on conflict (id) do nothing;
-- No insert/update policies: uploads go through a server action with the service role,
-- after it checks the user is an owner or office member of that company.
