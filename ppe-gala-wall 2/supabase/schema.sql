-- PPE Meet Gala 2026: run this whole file once in Supabase > SQL Editor.

create table public.settings (
  id int primary key default 1 check (id = 1),
  event_status text not null default 'active' check (event_status in ('active','paused')),
  display_mode text not null default 'auto' check (display_mode in ('slideshow','mosaic','auto')),
  slideshow_interval int not null default 7 check (slideshow_interval in (5,7,10)),
  approval_mode text not null default 'auto' check (approval_mode in ('auto','manual')),
  upload_open boolean not null default true,
  show_qr boolean not null default false
);
insert into public.settings (id) values (1);

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  image_url text not null,
  storage_path text not null,
  guest_name text check (char_length(guest_name) <= 40),
  uploaded_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  file_size bigint not null default 0
);
create index photos_uploaded_idx on public.photos (uploaded_at desc);

-- Guests can never choose their own status: the server decides from the admin setting.
create function public.set_photo_status() returns trigger language plpgsql security definer as $$
begin
  new.status := case when (select approval_mode from public.settings where id = 1) = 'auto' then 'approved' else 'pending' end;
  return new;
end $$;
create trigger photos_set_status before insert on public.photos for each row execute function public.set_photo_status();

alter table public.settings enable row level security;
alter table public.photos enable row level security;

create policy "settings readable" on public.settings for select to anon, authenticated using (true);
create policy "settings admin update" on public.settings for update to authenticated using (true) with check (true);

create policy "public sees approved" on public.photos for select to anon using (status = 'approved');
create policy "admin sees all" on public.photos for select to authenticated using (true);
create policy "guests can add while open" on public.photos for insert to anon, authenticated
  with check ((select upload_open from public.settings where id = 1));
create policy "admin update" on public.photos for update to authenticated using (true) with check (true);
create policy "admin delete" on public.photos for delete to authenticated using (true);

-- Storage bucket: public read, 10 MB limit, images only
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types, public = true;

create policy "photos read" on storage.objects for select to anon, authenticated using (bucket_id = 'photos');
create policy "photos guest upload" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'photos' and (select upload_open from public.settings where id = 1));
create policy "photos admin delete" on storage.objects for delete to authenticated using (bucket_id = 'photos');

-- Realtime
alter publication supabase_realtime add table public.photos, public.settings;
